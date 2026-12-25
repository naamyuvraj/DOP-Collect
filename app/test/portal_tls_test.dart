import 'dart:typed_data';

import 'package:crypto/crypto.dart';
import 'package:dop_collect/data/portal/portal_webview.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  final fake = Uint8List.fromList(List.generate(64, (i) => i));
  final fakePin = sha256.convert(fake).toString();
  const portal = 'https://dopagent.indiapost.gov.in/corp/AuthenticationController';

  test('an unpinned certificate is refused even on the real portal host', () {
    expect(PortalWebView.mayProceed(portal, fake, const []), isFalse);
  });

  test('a remotely pinned certificate on the exact host is accepted', () {
    expect(PortalWebView.mayProceed(portal, fake, [fakePin]), isTrue);
  });

  test('look-alike hosts, other schemes and empty URLs are refused', () {
    for (final url in [
      'https://dopagent.indiapost.gov.in.evil.tld/',
      'https://evil.tld/?x=dopagent.indiapost.gov.in',
      'https://indiapost.gov.in/',
      'http://dopagent.indiapost.gov.in/',
      '',
    ]) {
      expect(PortalWebView.mayProceed(url, fake, [fakePin]), isFalse, reason: url);
    }
  });

  test('no certificate bytes means no override', () {
    expect(PortalWebView.mayProceed(portal, null, [fakePin]), isFalse);
    expect(PortalWebView.mayProceed(portal, Uint8List(0), [fakePin]), isFalse);
  });
}
