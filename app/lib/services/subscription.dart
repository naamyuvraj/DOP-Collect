import 'dart:async';
import 'dart:convert';

import 'package:flutter/foundation.dart' show visibleForTesting;
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';

import '../data/credentials.dart';
import '../data/session.dart';
import 'analytics.dart';
import 'remote_config.dart';
import 'supabase_config.dart';

/// A plan the app can offer.
class Plan {
  final String code, name;
  final num priceInr;
  final int durationDays;

  /// Book-size band this plan is sold in (basic | standard | pro), or null for
  /// the trial and for plans from before tiers existed.
  final String? tier;

  /// Most live accounts the plan covers. Null = no ceiling.
  final int? maxAccounts;

  Plan(this.code, this.name, this.priceInr, this.durationDays,
      {this.tier, this.maxAccounts});
  factory Plan.fromJson(Map<String, dynamic> j) => Plan(
        j['code'] as String,
        (j['name'] ?? j['code']) as String,
        (j['price_inr'] as num?) ?? 0,
        (j['duration_days'] as num?)?.toInt() ?? 0,
        tier: j['tier'] as String?,
        maxAccounts: (j['max_accounts'] as num?)?.toInt(),
      );

  /// Same shape as the server's row, so a cached list reloads through
  /// [Plan.fromJson] unchanged.
  Map<String, Object?> toJson() => {
        'code': code,
        'name': name,
        'price_inr': priceInr,
        'duration_days': durationDays,
        'tier': tier,
        'max_accounts': maxAccounts,
      };

  bool get isFree => priceInr <= 0;

  /// Whether a book of [accounts] live accounts fits under this plan.
  bool covers(int accounts) => maxAccounts == null || accounts <= maxAccounts!;
}

/// Plans are priced by book size, as on dopcollect.in/#pricing: Basic covers up
/// to 300 live accounts, Standard up to 800, Pro has no ceiling. Each tier is
/// sold monthly and yearly.
abstract final class Tiers {
  /// The paid plans of the SMALLEST tier that covers [accounts] — what an agent
  /// with that book should be offered. Unknown book size (null) offers the
  /// smallest tier, the same as the `pay` function's fail-open rule: it can't
  /// refuse what it can't count either.
  ///
  /// A price list with no ceilings at all (an older server) is returned whole.
  static List<Plan> forBook(List<Plan> plans, int? accounts) {
    final paid = plans.where((p) => !p.isFree).toList();
    if (paid.every((p) => p.maxAccounts == null && p.tier == null)) return paid;
    final fits = paid.where((p) => p.covers(accounts ?? 0)).toList();
    if (fits.isEmpty) return paid;
    // No ceiling sorts last.
    int cap(Plan p) => p.maxAccounts ?? 1 << 30;
    final smallest = fits.map(cap).reduce((a, b) => a < b ? a : b);
    return fits.where((p) => cap(p) == smallest).toList();
  }

  /// "Up to 300 accounts", "301 to 800 accounts", "More than 800 accounts" —
  /// worded as on the website. The lower bound is the next-smaller ceiling in
  /// [plans].
  static String rangeLabel(Plan p, List<Plan> plans) {
    final below = plans
        .map((x) => x.maxAccounts)
        .whereType<int>()
        .where((c) => p.maxAccounts == null || c < p.maxAccounts!)
        .fold<int?>(null, (m, c) => m == null || c > m ? c : m);
    if (p.maxAccounts == null) {
      return below == null ? 'Any number of accounts' : 'More than $below accounts';
    }
    return below == null
        ? 'Up to ${p.maxAccounts} accounts'
        : '${below + 1} to ${p.maxAccounts} accounts';
  }

  /// Display name of a tier code: "standard" -> "Standard".
  static String name(String? tier) => tier == null || tier.isEmpty
      ? ''
      : tier[0].toUpperCase() + tier.substring(1);
}

/// Current entitlement for this agent.
class SubStatus {
  final String status; // trial | active | expired | unknown
  final String planCode;
  final List<Plan> plans;

  /// When access runs out. Kept so [daysLeft] can be recomputed as the clock
  /// moves: the server's count is only true at the instant it answered, and
  /// this status is cached to disk and read back on a later cold start. Without
  /// it an agent offline for a week still read "12 days left". Null only for
  /// an older cache written before this field existed.
  final DateTime? periodEnd;

  /// What the server said when it last answered — the fallback for a cache with
  /// no [periodEnd].
  final int _reportedDaysLeft;

  SubStatus(this.status, this.planCode, int daysLeft, this.plans,
      {this.periodEnd})
      : _reportedDaysLeft = daysLeft;

  /// Whole days of access remaining, counting a part-day as a day.
  int get daysLeft {
    final end = periodEnd;
    if (end == null) return _reportedDaysLeft;
    final ms = end.difference(DateTime.now()).inMilliseconds;
    return ms <= 0 ? 0 : (ms / Duration.millisecondsPerDay).ceil();
  }

  /// Server-driven on purpose. A local clock that has run past [periodEnd] is
  /// NOT treated as expired — the device may simply be offline or its clock
  /// wrong, and locking a paying agent out on that basis is the one failure
  /// this whole flow is built to avoid.
  bool get expired => status == 'expired';
}

/// Order details returned by the server, handed to the native checkout.
class RazorpayOrder {
  final String orderId, keyId, planCode, planName;
  final int amount; // paise
  RazorpayOrder(this.orderId, this.keyId, this.planCode, this.planName, this.amount);
}

/// What the native checkout returns on success.
class RazorpayResult {
  final String orderId, paymentId, signature;
  RazorpayResult(this.orderId, this.paymentId, this.signature);
}

/// Opens the Razorpay checkout sheet. This is a SEAM: it stays null in
/// patch builds (razorpay_flutter is native) and is set in the release build
/// to the real plugin call. Returns null if the user cancels.
typedef RazorpayOpener = Future<RazorpayResult?> Function(RazorpayOrder order);

/// Subscription / paywall client. Talks to the `pay` edge function; the app
/// never holds the Razorpay secret. Entitlement is keyed by the DOP agent_id.
class Subscription {
  Subscription._();

  static SubStatus? _current;
  static const _cacheKey = 'sub_status_v1';

  /// The last plan list the server gave us, kept on disk.
  ///
  /// The prices are the only thing standing between the paywall and a blank
  /// screen. They used to be fetched fresh every time and held nowhere, so the
  /// screen could render ONLY while a live call was succeeding: one flaky
  /// minute, a 429, a captive portal or a cold start on the train and the agent
  /// got "Couldn't load plans." above a Retry that re-ran the same failing
  /// call. A price list barely changes — cache it and show the last known one.
  static const _plansKey = 'sub_plans_v1';

  /// Set by the release build to the real razorpay_flutter implementation.
  static RazorpayOpener? opener;

  /// How many live accounts are in this phone's book — set at startup to the
  /// account repository's count. Decides which tier the paywall offers. A seam
  /// rather than a parameter because the paywall is opened from many places
  /// (the root gate, Settings, every gatePremium call) that don't all hold the
  /// repository. Null, or a throw, means "unknown", and the smallest tier shows.
  static Future<int> Function()? bookSize;

  static Future<int?> currentBookSize() async {
    try {
      return await bookSize?.call();
    } catch (_) {
      return null;
    }
  }

  /// Last failure reason (order / checkout / verify), for surfacing to the user.
  static String? lastError;

  /// Why the last [refresh] didn't land, or null if it did.
  ///
  /// Exists so a failure can never again be a blank rectangle. Every incident
  /// in this flow so far — missing dart-defines, a missing session, a dead
  /// network — produced the same silent empty screen, which is why each took a
  /// round trip to diagnose. The UI shows this.
  static String? lastStatusError;

  /// Fired whenever [current] changes. The app root listens so the hard gate
  /// can appear (or clear) the moment the background refresh lands, rather than
  /// waiting for the next cold start.
  static void Function()? onChanged;

  static SubStatus? get current => _current;

  /// True only when payments are switched on AND we KNOW the plan expired.
  /// Fail-open: no status yet / offline / error never blocks a paying agent.
  static bool get blocked =>
      RemoteConfig.paymentsEnabled && (_current?.expired ?? false);

  static Future<String> _agentId() async => (await Credentials.load()).agentId;

  /// Test seam — see [OtpService.client].
  @visibleForTesting
  static http.Client client = http.Client();

  /// Every `pay` call carries this device's verified session token when there
  /// is one; the server derives the agent id from it and ignores anything the
  /// client claims.
  ///
  /// Without a session the call still goes out: `status` answers with the
  /// public plan list (and no entitlement), which is what the paywall needs to
  /// render before anyone has signed in. `order` and `verify` 401, correctly.
  static Future<Map<String, dynamic>?> _call(Map<String, Object?> body) async {
    if (!SupabaseConfig.configured) return null;
    final session = await SessionStore.load();
    try {
      final res = await client
          .post(
            Uri.parse('${SupabaseConfig.url}/functions/v1/pay'),
            headers: {
              'apikey': SupabaseConfig.anonKey,
              'Authorization': 'Bearer ${SupabaseConfig.anonKey}',
              'Content-Type': 'application/json',
              'x-device-id': await Analytics.deviceId(),
            },
            body: jsonEncode({
              ...body,
              if (session != null) 'token': session.token,
            }),
          )
          .timeout(const Duration(seconds: 12));
      return jsonDecode(res.body) as Map<String, dynamic>;
    } catch (_) {
      return null;
    }
  }

  /// Load the cached status instantly (for the gate at startup).
  ///
  /// Authoritative: no cache (or an unreadable one) means "we don't know", NOT
  /// "keep whatever was in memory". Entitlement is per-agent and this is a
  /// static, so leaving a stale value here would carry one agent's plan into
  /// the next agent to sign in on the same phone.
  static Future<void> init() async {
    final p = await SharedPreferences.getInstance();
    // Prices first, and independently of the entitlement: the paywall must be
    // able to render on a cold start with no network, and an agent with no
    // entitlement cached still needs to see what they can buy.
    final plans = _readPlans(p);
    final raw = p.getString(_cacheKey);
    _current = plans.isEmpty ? null : SubStatus('unknown', '', 0, plans);
    if (raw != null) {
      try {
        final j = jsonDecode(raw) as Map<String, dynamic>;
        _current = SubStatus(
          j['status'] as String,
          j['planCode'] as String,
          (j['daysLeft'] as num).toInt(),
          plans,
          periodEnd: DateTime.tryParse((j['periodEnd'] as String?) ?? ''),
        );
      } catch (_) {/* unreadable cache — keep the plans, drop the status */}
    }
    unawaited(refresh());
  }

  static List<Plan> _readPlans(SharedPreferences p) {
    final raw = p.getString(_plansKey);
    if (raw == null) return const [];
    try {
      return (jsonDecode(raw) as List)
          .map((e) => Plan.fromJson((e as Map).cast<String, dynamic>()))
          .toList();
    } catch (_) {
      return const [];
    }
  }

  static Future<void> _writePlans(List<Plan> plans) async {
    if (plans.isEmpty) return; // never cache "none" over a good list
    try {
      final p = await SharedPreferences.getInstance();
      await p.setString(
          _plansKey, jsonEncode([for (final x in plans) x.toJson()]));
    } catch (_) {/* best effort — this is a convenience cache */}
  }

  /// Drop this agent's entitlement, in memory and on disk. Called on logout so
  /// the next agent on this phone starts from "unknown" and re-fetches their
  /// own, rather than inheriting the last one's.
  static Future<void> forget() async {
    _current = null;
    onChanged?.call();
    try {
      await (await SharedPreferences.getInstance()).remove(_cacheKey);
    } catch (_) {/* best effort — memory is already cleared */}
  }

  /// Pull fresh entitlement + plans from the server.
  ///
  /// A failure here is never fatal to the screen: [_current] keeps whatever was
  /// cached (including the plan list), and [lastStatusError] records why, so
  /// the paywall can say what happened instead of going blank.
  static Future<SubStatus?> refresh() async {
    if (!SupabaseConfig.configured) {
      // Almost always a build shipped without --dart-define-from-file=env.json,
      // which silently disables every cloud feature at once. Name it, so the
      // next person sees the cause on the screen instead of guessing.
      lastStatusError = 'This build has no server configuration.';
      return _current;
    }
    final j = await _call({'action': 'status'});
    if (j == null) {
      lastStatusError = 'No connection.';
      return _current;
    }
    if (j['ok'] != true) {
      final code = (j['error'] ?? j['code'] ?? '').toString();
      lastStatusError = switch (code) {
        'rate_limited' => 'Too many checks just now. Try again shortly.',
        'unauthorized' => 'Sign in again to see your plan.',
        'integrity_required' => 'This copy of the app can\'t be verified.',
        '' => 'The server couldn\'t answer.',
        _ => 'The server couldn\'t answer ($code).',
      };
      return _current;
    }
    lastStatusError = null;

    final plans = ((j['plans'] as List?) ?? const [])
        .map((e) => Plan.fromJson((e as Map).cast<String, dynamic>()))
        .toList();
    // Awaited, not fire-and-forget: a write still in flight when the next
    // refresh (or a fresh launch) reads the cache is a race, and it is cheap.
    await _writePlans(plans);
    // An `ok` response that carries no plans (a hiccup, or someone
    // deactivating every row mid-edit) must not blank a list we already have.
    final effectivePlans =
        plans.isEmpty ? (_current?.plans ?? const <Plan>[]) : plans;
    final status = (j['status'] as String?) ?? 'unknown';

    // `unknown` means "nobody is signed in on this device", so the server told
    // us the prices and nothing about any agent. Take the plans — the paywall
    // needs them to render — but leave the entitlement exactly as it was
    // instead of overwriting a known plan with a non-answer, and don't cache a
    // non-answer over a real one.
    if (status == 'unknown') {
      _current = SubStatus(
        _current?.status ?? 'unknown',
        _current?.planCode ?? '',
        _current?.daysLeft ?? 0,
        effectivePlans,
        periodEnd: _current?.periodEnd,
      );
      onChanged?.call();
      return _current;
    }

    final periodEnd = DateTime.tryParse((j['periodEnd'] as String?) ?? '');
    _current = SubStatus(status, (j['planCode'] as String?) ?? '',
        (j['daysLeft'] as num?)?.toInt() ?? 0, effectivePlans,
        periodEnd: periodEnd);
    onChanged?.call();
    final p = await SharedPreferences.getInstance();
    await p.setString(
        _cacheKey,
        jsonEncode({
          'status': _current!.status,
          'planCode': _current!.planCode,
          'daysLeft': _current!.daysLeft,
          // Stored so a later cold start can age the count instead of
          // replaying whatever number the server happened to send.
          if (periodEnd != null) 'periodEnd': periodEnd.toIso8601String(),
        }));
    return _current;
  }

  /// Full purchase flow: create order -> open Razorpay -> verify -> refresh.
  /// Returns true on a verified payment. Throws [CheckoutUnavailable] if the
  /// native checkout isn't wired yet (patch build).
  static Future<bool> purchase(String planCode) async {
    lastError = null;
    // Belt to the UI's braces. While pricing is agreed per agent there is no
    // published price to charge, so no path may reach a checkout — not a stale
    // screen, not a deep link, not a build that shipped before the flag. The
    // `pay` function refuses the same thing server-side.
    if (!RemoteConfig.selfServeBilling) {
      lastError = 'Plans aren\'t on sale yet — we\'ll set your price with you.';
      return false;
    }
    if ((await _agentId()).isEmpty) {
      lastError = 'No agent id — sign in first.';
      return false;
    }
    final o = await _call({'action': 'order', 'planCode': planCode});
    if (o != null && o['error'] == 'plan_too_small') {
      lastError = 'Your book has ${o['accounts']} accounts, and this plan '
          'covers up to ${o['maxAccounts']}. Choose the plan for your book '
          'size — tap refresh at the top if it isn\'t showing.';
      return false;
    }
    if (o == null || o['ok'] != true) {
      lastError = 'Order failed: ${o?['error'] ?? o?['detail'] ?? 'no response from server'}';
      return false;
    }
    final order = RazorpayOrder(o['orderId'] as String, o['keyId'] as String,
        planCode, (o['planName'] ?? '') as String, (o['amount'] as num).toInt());
    final open = opener;
    if (open == null) throw const CheckoutUnavailable();
    final res = await open(order); // sets lastError on a sheet error
    if (res == null) return false; // cancelled or sheet error
    final v = await _call({
      'action': 'verify', 'planCode': planCode,
      'orderId': res.orderId, 'paymentId': res.paymentId, 'signature': res.signature,
    });
    final ok = v != null && v['ok'] == true;
    if (!ok) lastError = 'Verify failed: ${v?['error'] ?? 'no response'}';
    if (ok) await refresh();
    return ok;
  }
}

class CheckoutUnavailable implements Exception {
  const CheckoutUnavailable();
}
