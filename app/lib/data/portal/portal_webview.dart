import 'dart:async';
import 'dart:typed_data';

import 'package:crypto/crypto.dart';
import 'package:flutter/material.dart';
import 'package:webview_flutter/webview_flutter.dart';
import 'package:webview_flutter_android/webview_flutter_android.dart';

import '../../services/analytics.dart';
import '../../services/remote_config.dart';

/// How the portal WebViews are configured — one place, because getting it
/// wrong is invisible in code review and obvious on a handset.
///
/// The DOP portal is a Finacle deployment from ~2017: fixed-width tables, no
/// `<meta name="viewport">` anywhere on the login page (verified against
/// `recon/live/01_login__before_submit.html`). A page like that has exactly two
/// rendering modes on a phone:
///
///   * **Desktop layout, zoomed out to fit** — the browser lays the page out at
///     a desktop width and scales the whole thing down. Everything stays where
///     the page author put it; the agent pinch-zooms to read a field. This is
///     what "Request desktop site" does in Chrome, and it is what every other
///     app that drives this portal looks like.
///   * **Reflowed to the phone's width** — the browser pretends the viewport is
///     ~360 CSS px. A 980 px table does not fit in 360 px, so cells collide,
///     columns clip off the right edge, and anything positioned relative to the
///     page ends up somewhere the agent cannot reach or tap.
///
/// We were shipping the second one, and not on purpose: a desktop User-Agent
/// was set (so the *server* sends desktop HTML) but nothing told the WebView to
/// *lay it out* at desktop width. `webview_flutter_android` 4.13.0 constructs
/// every controller with `setUseWideViewPort(false)` — see
/// `android_webview_controller.dart:151` — so the default is the reflow mode,
/// and `setLoadWithOverviewMode(true)`, which it also sets, does nothing
/// without it. Desktop HTML, phone layout: the worst of both.
///
/// That is not only cosmetic. A control the agent has to touch himself — the
/// reCAPTCHA checkbox the portal now raises after a rejected login — can land
/// off-screen or underneath another cell, which reads as "the reCAPTCHA doesn't
/// work". Nothing is wrong with the reCAPTCHA; it was never reachable.
class PortalWebView {
  PortalWebView._();

  /// The legacy portal serves its mobile-hostile pages to anything that does
  /// not look like a desktop browser, so this is not optional.
  static const desktopUa =
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 '
      '(KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36';

  /// The only host the portal WebView may ever accept a TLS error for.
  static const portalHost = 'dopagent.indiapost.gov.in';

  /// SHA-256 of the portal's leaf certificate (DER), lower-case hex.
  ///
  /// `*.indiapost.gov.in`, issued by Sectigo Public Server Authentication CA OV
  /// R36, valid 2 Nov 2026 – 19 May 2027. Add the next one through
  /// `app_config.portal_cert_pins` (no release needed) before this expires.
  static const _bundledPins = {
    'd4df4453ea0ccd49f16754303bf1ffa213f1862b24f6d35defebcbe601f2b137',
  };

  /// Whether a TLS error may be overridden: ONLY for the exact portal host AND
  /// a certificate we have pinned.
  ///
  /// This used to proceed for any URL that merely CONTAINED "indiapost.gov.in"
  /// (or was empty), with any certificate at all. That was written for the old
  /// eMudhra chain, whose intermediate the server did not send. On a hostile
  /// Wi-Fi it meant a self-signed fake of the portal loaded under the real
  /// origin, passed the autofill origin check, and was typed the agent's DOP
  /// password. Since the Sectigo certificate (Nov 2026) the chain verifies and
  /// telemetry shows no TLS errors at all, so a normal device never gets here.
  /// The pin keeps one safe escape hatch: an old phone that lacks the Sectigo
  /// root still reaches the REAL portal, and nothing else.
  @visibleForTesting
  static bool mayProceed(String url, Uint8List? der, Iterable<String> extraPins) {
    final uri = Uri.tryParse(url);
    if (uri == null || uri.scheme != 'https' || uri.host != portalHost) {
      return false;
    }
    if (der == null || der.isEmpty) return false;
    final fp = sha256.convert(der).toString();
    return _bundledPins.contains(fp) || extraPins.contains(fp);
  }

  /// Android reports TLS errors here instead of loading the page. Proceed only
  /// when [mayProceed] says so; cancel everything else. Every error is logged
  /// (`portal_ssl_error`) with the certificate fingerprint, so a rotated portal
  /// certificate shows up on the dashboard before agents notice.
  static void attachSslHandler(NavigationDelegate delegate, String screenName) {
    final platform = delegate.platform;
    if (platform is AndroidNavigationDelegate) {
      platform.setOnSSlAuthError((error) async {
        final url = error is AndroidSslAuthError ? error.url : '';
        final der = error.certificate?.data;
        final fp = (der == null || der.isEmpty)
            ? 'none'
            : sha256.convert(der).toString();
        final ok = mayProceed(url, der, RemoteConfig.portalCertPins);
        unawaited(Analytics.error(
          'portal_ssl_error',
          'SSL error on ${Uri.tryParse(url)?.host ?? '?'}: ${error.description}',
          detail: 'cert_sha256=$fp proceeded=$ok',
          screen: screenName,
        ));
        if (ok) {
          await error.proceed();
        } else {
          await error.cancel();
        }
      });
    }
  }

  /// Build a [WebViewWidget] with Android Hybrid Composition enabled.
  ///
  /// On Android, Texture Layer composition with hardware acceleration can render
  /// a solid black screen on certain GPU drivers (Mali, Adreno). Using Hybrid
  /// Composition (`displayWithHybridComposition: true`) forces the Android
  /// WebView to paint directly to native view surface and solves the black screen.
  static Widget buildWidget(WebViewController controller) {
    if (controller.platform is AndroidWebViewController) {
      return WebViewWidget.fromPlatformCreationParams(
        params: AndroidWebViewWidgetCreationParams(
          controller: controller.platform,
          displayWithHybridComposition: true,
        ),
      );
    }
    return WebViewWidget(controller: controller);
  }

  /// Lay pages out at desktop width and zoom out to fit — the "mini desktop
  /// view".
  ///
  /// Safe to call before the first `loadRequest`, and cheap enough to call
  /// again later. Android is the whole fleet; the iOS branch exists so this
  /// does not silently become an Android-only behaviour if the app is ever
  /// built for it.
  static Future<void> applyDesktopViewport(WebViewController controller) async {
    await controller.setBackgroundColor(const Color(0xFFFFFFFF));
    final platform = controller.platform;
    if (platform is AndroidWebViewController) {
      // The one line that matters. With no viewport meta on the page, Android
      // then lays out at its 980 CSS px default and `loadWithOverviewMode`
      // (already true) scales that to the screen.
      await platform.setUseWideViewPort(true);
      // Honour the page's own font sizes. A phone set to a large system font
      // scales WebView text by up to 130%, which overflows a fixed-width table
      // just as badly as a narrow viewport does — a "broken layout" that only
      // reproduces on the handsets whose owners turned the text size up.
      await platform.setTextZoom(100);
      // Pinch to read the small print / hit the reCAPTCHA checkbox.
      await platform.enableZoom(true);
    }
  }

  /// iOS/WKWebView fallback: it has no `useWideViewPort`, so the layout width
  /// has to be asked for in the page itself. Injected only when the page does
  /// not already declare a viewport — overriding a page that made its own
  /// choice would be a regression, not a fix.
  ///
  /// A no-op on Android, where [applyDesktopViewport] has already done it
  /// properly and a meta tag would only fight the setting.
  static const wideViewportMetaJs = r'''
    (function(){
      if(document.querySelector('meta[name="viewport" i]')) return 'had-one';
      var m=document.createElement('meta');
      m.setAttribute('name','viewport');
      m.setAttribute('content','width=980, initial-scale='+
        (Math.min(1,(window.screen.width||360)/980)));
      (document.head||document.documentElement).appendChild(m);
      return 'added';
    })();
  ''';
}

