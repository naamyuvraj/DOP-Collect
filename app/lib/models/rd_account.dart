import 'dart:math' as math;

import 'package:intl/intl.dart';

import '../calc/po_calc.dart';

enum Fortnight { first, second }

enum CollectionStatus { pending, deposited }

/// One Recurring Deposit account on the agent's list.
///
/// Core fields come from the "Agent Inquire and Update" list (Account No, Name,
/// Denomination, Month Paid Upto, Next Due Date, serial). The optional detail
/// fields (opening date, exact total deposit, pending/default installments,
/// last deposit) come from the per-account detail page via Deep Sync.
class RdAccount {
  final String accountNumber;
  final String customerName;
  final int denominationAmount;
  final DateTime nextDueDate;
  final int monthsPaid;
  final int serial;
  final CollectionStatus status;

  /// This account's own ASLAAS number, as held on the portal
  /// (`ASLAAS_NO_ARRAY[i]` on the installment screen). It differs per account —
  /// it is NOT one number for the whole agency — so it lives here, not in
  /// settings. Null until harvested from the portal or typed in.
  final String? aslaas;

  // --- Agent's own field-collection settings (never from the portal) ---

  /// Position in the round the agent actually walks. Null until he arranges his
  /// route; the sheet then falls back to due date.
  final int? routeOrder;

  /// This customer's own per-visit amount, when the agent has set one. Null —
  /// the normal case — means the book-wide rule applies (the installment over
  /// the month; see [DailyRule]). It exists so one customer who pays ₹50 a day
  /// on a ₹1,000 RD doesn't force him to change the rule for everyone.
  final int? dailyAmount;

  // --- Detail fields (Deep Sync; null until fetched) ---
  final DateTime? openingDate;
  final int? totalDeposit; // exact, from detail page
  final int? pendingInstallments;
  final int? defaultInstallments;
  final DateTime? lastDepositDate;

  // --- Closure (never from the portal directly; inferred by a COMPLETE sync)

  /// When a finished sync first found this account gone from the agent's
  /// portal listing — i.e. matured and closed, or transferred away.
  ///
  /// The portal offers no status column and no closure event: an account that
  /// closes simply stops appearing in "Agent Inquire and Update". So absence
  /// from a sync that read EVERY page is the only closure signal there is, and
  /// this is where it is recorded. Null means live.
  ///
  /// The row is kept rather than deleted because `collections` holds real money
  /// the agent took at this customer's door, and deleting the account would
  /// leave that ledger with no name against it.
  final DateTime? closedAt;

  const RdAccount({
    required this.accountNumber,
    required this.customerName,
    required this.denominationAmount,
    required this.nextDueDate,
    required this.monthsPaid,
    this.serial = 0,
    this.status = CollectionStatus.pending,
    this.aslaas,
    this.routeOrder,
    this.dailyAmount,
    this.openingDate,
    this.totalDeposit,
    this.pendingInstallments,
    this.defaultInstallments,
    this.lastDepositDate,
    this.closedAt,
  });

  /// First fortnight (due day 1-15) or second (16+).
  Fortnight get fortnight =>
      nextDueDate.day <= 15 ? Fortnight.first : Fortnight.second;

  int get amountDue => denominationAmount;

  /// Exact deposited if known, else estimate (denomination x months paid).
  int get depositedAmount => totalDeposit ?? denominationAmount * monthsPaid;
  bool get hasDetail => openingDate != null || totalDeposit != null;

  /// True once a complete sync has found this account gone from the portal.
  bool get isClosed => closedAt != null;

  // --- Derived (no detail fetch needed) ------------------------------------
  // Everything below is computed from the list fields the way the reference app
  // does it, so a plain list sync fills the whole account view — no per-account
  // detail crawl (which is what made "Deep Sync" slow).

  /// RD tenure in months: 5 years (60), or 10 (120) once continued.
  ///
  /// How the portal shows the end of a term:
  ///
  ///     59 paid   due 18-08-2026   last installment due
  ///     60 paid   due (blank)      matured — no deposit possible for a month
  ///     60 paid   due 18-09-2026   the customer continued; collect as usual
  ///
  /// A blank due date never reaches this getter — the row is recorded as
  /// matured (`recordMatured`). So a LIVE account at 60 paid has a due date,
  /// and that only happens after the blank month, when it has been continued.
  /// Deep Sync's "pending installments" is deliberately not consulted: it is a
  /// snapshot, and one taken during the blank month says 0 left for an
  /// account the portal now shows as continuing.
  int get termMonths => monthsPaid >= 60 ? 120 : 60;
  int get termYears => (termMonths / 12).round();

  /// Derived opening date. Installments are sequential from opening, so the next
  /// unpaid one (the monthsPaid+1-th) falls monthsPaid months after opening —
  /// hence opening = nextDue − monthsPaid months. Exact even for defaulters.
  DateTime get derivedOpeningDate => _minusMonths(nextDueDate, monthsPaid);

  /// The opening date to show: the exact one if a detail fetch ever stored it,
  /// otherwise the derived one.
  DateTime get effectiveOpeningDate => openingDate ?? derivedOpeningDate;

  /// Installments still to run before maturity.
  int get installmentsToMaturity =>
      (termMonths - monthsPaid).clamp(0, termMonths);

  /// Finished, or within two installments of finishing, its term.
  ///
  /// Counted from `monthsPaid`, which every sync refreshes — never from
  /// [pendingInstallments], a Deep Sync snapshot that syncs carry forward
  /// unchanged and that is therefore wrong a month after it was taken.
  ///
  /// A live account at 60 paid has been continued (see [termMonths]) and is
  /// not here. A CLOSED account past its 60th installment has matured,
  /// whatever was left of a continuation. One that closed earlier left the portal for some
  /// other reason (premature closure, transfer) and did not mature.
  bool get atMaturity => isClosed
      ? monthsPaid >= 58
      : monthsPaid > 0 && installmentsToMaturity <= 2;

  /// Date of the last deposit, exactly as the portal reports it.
  ///
  /// Deliberately NOT derived. It was previously guessed as `nextDue − 1 month`
  /// (the last installment's due period), which is wrong whenever a customer
  /// pays late, early, or several installments at once. The real transaction
  /// date only exists on the account's detail page, so this stays null until a
  /// detail fetch has run and the UI shows "—".
  DateTime? get effectiveLastDeposit => lastDepositDate;

  /// True once the exact portal figures have been pulled for this account.
  bool get hasExactDetail => lastDepositDate != null || totalDeposit != null;

  /// Total principal paid in over the full term (the "Paid Amount" figure).
  int get fullTermAmount => denominationAmount * termMonths;

  /// Interest rate locked at this account's opening (see [PoCalc.rdRateOn]) —
  /// NOT the current rate, so maturity is projected correctly for old accounts.
  double get annualRate => PoCalc.rdRateOn(effectiveOpeningDate);

  /// Projected India Post RD maturity value (quarterly compounding):
  ///   M = R · ((1+i)^n − 1) / (1 − (1+i)^(−1/3)),  i = rate/400, n = quarters.
  int get maturityAmount {
    final i = annualRate / 400.0;
    final n = termMonths / 3.0;
    final numerator = math.pow(1 + i, n) - 1;
    final denominator = 1 - math.pow(1 + i, -1 / 3);
    if (denominator == 0) return fullTermAmount;
    return (denominationAmount * numerator / denominator).round();
  }

  static DateTime _minusMonths(DateTime d, int months) {
    final total = d.year * 12 + (d.month - 1) - months;
    final y = total ~/ 12;
    final m = total % 12 + 1;
    final lastDay = DateTime(y, m + 1, 0).day; // clamp e.g. 31 -> 28/30
    return DateTime(y, m, d.day > lastDay ? lastDay : d.day);
  }

  String get dueDateLabel => DateFormat('dd-MMM-yyyy').format(nextDueDate);
  String get dueDateIso => DateFormat('yyyy-MM-dd').format(nextDueDate);
  String get openingDateIso =>
      DateFormat('yyyy-MM-dd').format(effectiveOpeningDate);
  String get lastDepositIso => effectiveLastDeposit == null
      ? '—'
      : DateFormat('yyyy-MM-dd').format(effectiveLastDeposit!);
  String get openingDateLabel =>
      DateFormat('dd-MMM-yyyy').format(effectiveOpeningDate);
  String get lastDepositLabel => effectiveLastDeposit == null
      ? '—'
      : DateFormat('dd-MMM-yyyy').format(effectiveLastDeposit!);

  /// True when this customer has a per-visit amount of their own, overriding
  /// the book-wide rule. See [DailyRule].
  bool get hasOwnDailyAmount => dailyAmount != null && dailyAmount! > 0;

  RdAccount copyWith({
    // The portal's own figures. Normally a sync rewrites the whole row, but a
    // maturing account never appears as an account row again — its last word is
    // the maturity row — so those three have to be settable here too.
    String? customerName,
    int? denominationAmount,
    int? monthsPaid,
    CollectionStatus? status,
    int? serial,
    String? aslaas,
    int? routeOrder,
    int? dailyAmount,
    DateTime? openingDate,
    int? totalDeposit,
    int? pendingInstallments,
    int? defaultInstallments,
    DateTime? lastDepositDate,
    DateTime? closedAt,
  }) =>
      RdAccount(
        accountNumber: accountNumber,
        customerName: customerName ?? this.customerName,
        denominationAmount: denominationAmount ?? this.denominationAmount,
        nextDueDate: nextDueDate,
        monthsPaid: monthsPaid ?? this.monthsPaid,
        serial: serial ?? this.serial,
        status: status ?? this.status,
        aslaas: aslaas ?? this.aslaas,
        routeOrder: routeOrder ?? this.routeOrder,
        dailyAmount: dailyAmount ?? this.dailyAmount,
        openingDate: openingDate ?? this.openingDate,
        totalDeposit: totalDeposit ?? this.totalDeposit,
        pendingInstallments: pendingInstallments ?? this.pendingInstallments,
        defaultInstallments: defaultInstallments ?? this.defaultInstallments,
        lastDepositDate: lastDepositDate ?? this.lastDepositDate,
        closedAt: closedAt ?? this.closedAt,
      );

  Map<String, Object?> toMap() => {
        'account_number': accountNumber,
        'customer_name': customerName,
        'denomination_amount': denominationAmount,
        'next_due_date': nextDueDate.toIso8601String(),
        'months_paid': monthsPaid,
        'serial': serial,
        'status': status.name,
        'aslaas': aslaas,
        'route_order': routeOrder,
        'daily_amount': dailyAmount,
        'opening_date': openingDate?.toIso8601String(),
        'total_deposit': totalDeposit,
        'pending_installments': pendingInstallments,
        'default_installments': defaultInstallments,
        'last_deposit_date': lastDepositDate?.toIso8601String(),
        'closed_at': closedAt?.toIso8601String(),
      };

  factory RdAccount.fromMap(Map<String, Object?> m) => RdAccount(
        accountNumber: m['account_number'] as String,
        customerName: m['customer_name'] as String,
        denominationAmount: (m['denomination_amount'] as num).toInt(),
        nextDueDate: DateTime.parse(m['next_due_date'] as String),
        monthsPaid: (m['months_paid'] as num?)?.toInt() ?? 0,
        serial: (m['serial'] as num?)?.toInt() ?? 0,
        status:
            CollectionStatus.values.byName(m['status'] as String? ?? 'pending'),
        aslaas: _text(m['aslaas']),
        routeOrder: (m['route_order'] as num?)?.toInt(),
        dailyAmount: (m['daily_amount'] as num?)?.toInt(),
        openingDate: _dt(m['opening_date']),
        totalDeposit: (m['total_deposit'] as num?)?.toInt(),
        pendingInstallments: (m['pending_installments'] as num?)?.toInt(),
        defaultInstallments: (m['default_installments'] as num?)?.toInt(),
        lastDepositDate: _dt(m['last_deposit_date']),
        closedAt: _dt(m['closed_at']),
      );

  static DateTime? _dt(Object? v) =>
      v == null ? null : DateTime.tryParse(v as String);

  /// Non-empty text or null — an empty ASLAAS cell means "not set", not "".
  static String? _text(Object? v) {
    final s = (v as String?)?.trim() ?? '';
    return s.isEmpty ? null : s;
  }
}
