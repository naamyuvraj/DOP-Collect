import 'dart:async';
import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:webview_flutter/webview_flutter.dart';

import '../../data/account_repository.dart';
import '../../data/credentials.dart';
import '../../data/portal/portal.dart';
import '../../data/portal/portal_webview.dart';
import '../../data/portal/portal_sync.dart';
import '../../services/analytics.dart';
import '../../services/screen_security.dart';
import '../../theme/app_theme.dart';

/// Deep Sync: after login, crawls each account's detail page to pull opening
/// date, exact total deposit, pending/default installments — the data the list
/// screen lacks. One-time-ish (opening date & term never change); slow (~10-15
/// min for the whole book) but resumable — each account is saved as it loads.
class DeepSyncScreen extends StatefulWidget {
  const DeepSyncScreen({super.key, required this.repo});
  final AccountRepository repo;

  static const _desktopUa = PortalWebView.desktopUa;

  @override
  State<DeepSyncScreen> createState() => _DeepSyncScreenState();
}

class _DeepSyncScreenState extends State<DeepSyncScreen> {
  // Portal runs, speech results and route pops all call back after an await.
  // If the screen was closed meanwhile, a bare setState crashes the app
  // ("Null check operator used on a null value" in State.setState — seen in
  // the field). A closed screen has nothing to repaint, so drop the update.
  @override
  void setState(VoidCallback fn) {
    if (mounted) super.setState(fn);
  }

  late final WebViewController _controller;
  late final PortalSyncEngine _engine;
  Credentials _creds = const Credentials();
  late final Future<void> _credsReady;
  bool _busy = false;
  String? _progress;

  @override
  void initState() {
    super.initState();
    // Same live DOP banking login as SyncScreen, same password typed into it —
    // so the same capture block, for as long as this screen is up. This screen
    // was missed when SyncScreen was hardened: with screenshots allowed (the
    // fleet default), a screen recorder or the recents thumbnail would catch a
    // filled-in banking login here.
    unawaited(ScreenSecurity.forceOn());
    final delegate = NavigationDelegate(
      onWebResourceError: (error) {
        unawaited(Analytics.error(
          'portal_web_error',
          'DeepSync web resource error: ${error.description} (${error.errorCode})',
          detail: 'type: ${error.errorType}',
          screen: 'DeepSyncScreen',
        ));
        if (mounted) {
          setState(() {
            _progress = 'Connection error: ${error.description}';
          });
        }
      },
      onHttpError: (error) {
        unawaited(Analytics.error(
          'portal_http_error',
          'DeepSync HTTP ${error.response?.statusCode}',
          detail: 'request: ${error.request?.uri}',
          screen: 'DeepSyncScreen',
        ));
      },
      onPageStarted: (url) {
        unawaited(Analytics.track('deep_sync_page_started', {'url': url}));
      },
      onPageFinished: (url) {
        unawaited(Analytics.track('deep_sync_page_finished', {'url': url}));
        _engine.notifyPageFinished();
        unawaited(
            _controller.runJavaScript(PortalWebView.wideViewportMetaJs));
        _autofillIfLogin();
      },
    );
    PortalWebView.attachSslHandler(delegate, 'DeepSyncScreen');
    _controller = WebViewController()
      ..setJavaScriptMode(JavaScriptMode.unrestricted)
      ..setUserAgent(DeepSyncScreen._desktopUa)
      ..setNavigationDelegate(delegate);
    // Same desktop layout as SyncScreen — this screen drives the same portal.
    unawaited(PortalWebView.applyDesktopViewport(_controller));
    unawaited(_controller.loadRequest(Uri.parse(Portal.agentLoginUrl)));
    _engine = PortalSyncEngine(_controller);
    _credsReady = Credentials.load().then((c) => _creds = c);
  }

  @override
  void dispose() {
    // Back to whatever the fleet setting says, however we left this screen.
    unawaited(ScreenSecurity.applySaved());
    super.dispose();
  }

  // Credentials are only ever typed on the real portal origin — the guard is
  // inside the injected script below (see SyncScreen for why the navigation
  // allowlist was removed: it broke the portal's post-login window flow).
  Future<void> _autofillIfLogin() async {
    await _credsReady;
    if (!_creds.hasAny) return;
    final idVal = jsonEncode(_creds.agentId);
    final pwVal = jsonEncode(_creds.password);
    final js = '''
      (function() {
        if (location.origin !== 'https://dopagent.indiapost.gov.in') return;
        function fire(el){['input','change','keyup','blur'].forEach(function(t){
          el.dispatchEvent(new Event(t,{bubbles:true}));});}
        var id = document.querySelector('[name="AuthenticationFG.USER_PRINCIPAL"]');
        var pw = document.querySelector('[name="AuthenticationFG.ACCESS_CODE"]');
        if (!id && !pw) return;
        if (id && !id.value && $idVal) { id.value = $idVal; fire(id); }
        if (pw && !pw.value && $pwVal) { pw.value = $pwVal; fire(pw); }
      })();
    ''';
    await _controller.runJavaScript(js);
    Future.delayed(const Duration(milliseconds: 700), () {
      if (mounted) _controller.runJavaScript(js);
    });
  }

  Future<void> _run() async {
    setState(() {
      _busy = true;
      _progress = 'Opening account list…';
    });
    try {
      final n = await _engine.deepSync(
        onAccount: (d) => widget.repo.applyDetail(d),
        onProgress: (page, total, done) => setState(
            () => _progress = 'Page $page/$total · $done accounts read'),
      );
      if (!mounted) return;
      Navigator.of(context).pop(true);
      _snack('Deep sync complete · $n accounts detailed.');
    } catch (e) {
      _snack('Deep sync failed: $e');
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  void _snack(String m) {
    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(duration: const Duration(seconds: 3), content: Text(m)));
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Deep Sync'),
        bottom: PreferredSize(
          preferredSize: const Size.fromHeight(24),
          child: Padding(
            padding: const EdgeInsets.only(bottom: 8, left: 16, right: 16),
            child: Align(
              alignment: Alignment.centerLeft,
              child: Text(
                _progress ??
                    'Log in, type the captcha, then Start. Takes ~10-15 min.',
                style: AppTheme.body(11, color: AppTheme.inkMuted),
              ),
            ),
          ),
        ),
      ),
      body: Stack(
        children: [
          PortalWebView.buildWidget(_controller),
          if (_busy)
            Container(
              color: Colors.black.withValues(alpha: 0.5),
              alignment: Alignment.center,
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  const CircularProgressIndicator(color: Colors.white),
                  const SizedBox(height: 16),
                  Text(_progress ?? 'Reading details…',
                      style: AppTheme.body(14, color: Colors.white)),
                  const SizedBox(height: 4),
                  Text('Keep this screen open',
                      style: AppTheme.body(11, color: Colors.white70)),
                ],
              ),
            ),
        ],
      ),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: _busy ? null : _run,
        icon: const Icon(Icons.download_for_offline_outlined, size: 18),
        label: const Text('Start'),
      ),
    );
  }
}
