import 'package:dop_collect/services/subscription.dart';
import 'package:flutter_test/flutter_test.dart';

/// The price list as dopcollect.in/#pricing sells it.
List<Plan> website() => [
      Plan('trial', 'Free trial', 0, 60),
      Plan('basic_m', 'Basic Monthly', 149, 30, tier: 'basic', maxAccounts: 300),
      Plan('basic_y', 'Basic Yearly', 1499, 365, tier: 'basic', maxAccounts: 300),
      Plan('standard_m', 'Standard Monthly', 299, 30, tier: 'standard', maxAccounts: 800),
      Plan('standard_y', 'Standard Yearly', 2999, 365, tier: 'standard', maxAccounts: 800),
      Plan('pro_m', 'Pro Monthly', 499, 30, tier: 'pro'),
      Plan('pro_y', 'Pro Yearly', 4999, 365, tier: 'pro'),
    ];

List<String> codes(List<Plan> ps) => ps.map((p) => p.code).toList()..sort();

void main() {
  group('Tiers.forBook', () {
    test('offers the smallest tier that covers the book, monthly and yearly', () {
      expect(codes(Tiers.forBook(website(), 120)), ['basic_m', 'basic_y']);
      expect(codes(Tiers.forBook(website(), 300)), ['basic_m', 'basic_y']);
      expect(codes(Tiers.forBook(website(), 301)), ['standard_m', 'standard_y']);
      expect(codes(Tiers.forBook(website(), 800)), ['standard_m', 'standard_y']);
      expect(codes(Tiers.forBook(website(), 801)), ['pro_m', 'pro_y']);
      expect(codes(Tiers.forBook(website(), 5000)), ['pro_m', 'pro_y']);
    });

    test('never offers the free trial', () {
      expect(Tiers.forBook(website(), 0).any((p) => p.isFree), isFalse);
    });

    test('unknown book size offers the smallest tier', () {
      expect(codes(Tiers.forBook(website(), null)), ['basic_m', 'basic_y']);
    });

    test('a price list without tiers (older server) is offered whole', () {
      final legacy = [
        Plan('trial', 'Free trial', 0, 60),
        Plan('monthly', 'Monthly', 299, 30),
        Plan('yearly', 'Yearly', 2499, 365),
      ];
      expect(codes(Tiers.forBook(legacy, 900)), ['monthly', 'yearly']);
    });

    test('a tier retired from the list drops out; the next one up is offered', () {
      final noBasic = website().where((p) => p.tier != 'basic').toList();
      expect(codes(Tiers.forBook(noBasic, 100)), ['standard_m', 'standard_y']);
    });
  });

  group('Tiers.rangeLabel', () {
    test('reads like the website', () {
      final all = website();
      Plan by(String c) => all.firstWhere((p) => p.code == c);
      expect(Tiers.rangeLabel(by('basic_m'), all), 'Up to 300 accounts');
      expect(Tiers.rangeLabel(by('standard_y'), all), '301 to 800 accounts');
      expect(Tiers.rangeLabel(by('pro_m'), all), 'More than 800 accounts');
    });
  });

  test('tier fields survive the on-disk cache round trip', () {
    final p = website()[3];
    final back = Plan.fromJson(p.toJson());
    expect(back.tier, 'standard');
    expect(back.maxAccounts, 800);
    expect(Plan.fromJson(website()[5].toJson()).maxAccounts, isNull);
  });
}
