import 'package:dop_collect/data/account_repository.dart';
import 'package:dop_collect/data/portal/agent_list_parser.dart';
import 'package:dop_collect/models/rd_account.dart';
import 'package:dop_collect/models/summaries.dart';
import 'package:flutter_test/flutter_test.dart';

/// Who belongs under Maturity, and the five-year / ten-year term behind it.
///
/// How the portal shows the end of a term, on one real account:
///
///     30 Jul 2026   59 paid   due 18-08-2026   last installment due
///     20 Aug 2026   60 paid   due (blank)      matured, no deposits this month
///      3 Oct 2026   60 paid   due 18-09-2026   continued: collect as usual
///
/// Blank = matured. A due date after the blank month = continuing.
void main() {
  final now = DateTime(2026, 10, 3);

  RdAccount account(
          {required int monthsPaid, int? pending, DateTime? closedAt}) =>
      RdAccount(
        accountNumber: '020000000001',
        customerName: 'TEST',
        denominationAmount: 3200,
        nextDueDate: DateTime(2026, 9, 18),
        monthsPaid: monthsPaid,
        pendingInstallments: pending,
        closedAt: closedAt,
      );

  bool listed(RdAccount a) => AccountFilter.maturity.test(a, now);

  test('the term is five years, ten once a live account passes 60', () {
    expect(account(monthsPaid: 59).termMonths, 60);
    expect(account(monthsPaid: 59).installmentsToMaturity, 1);
    expect(account(monthsPaid: 60).termMonths, 120);
    expect(account(monthsPaid: 60).installmentsToMaturity, 60);
  });

  test('58 and 59 paid are about to mature', () {
    expect(listed(account(monthsPaid: 57)), isFalse);
    expect(listed(account(monthsPaid: 58)), isTrue);
    expect(listed(account(monthsPaid: 59)), isTrue);
  });

  test('60 paid WITH a due date has continued and is collected, not matured',
      () {
    final a = account(monthsPaid: 60);
    expect(listed(a), isFalse);
    expect(AccountFilter.all.test(a, now), isTrue);
  });

  test('a continued account matures at the end of its tenth year', () {
    expect(listed(account(monthsPaid: 61)), isFalse);
    expect(listed(account(monthsPaid: 117)), isFalse);
    expect(listed(account(monthsPaid: 118)), isTrue);
  });

  test('a Deep Sync snapshot cannot hide or add anyone', () {
    expect(listed(account(monthsPaid: 59, pending: 6)), isTrue,
        reason: 'six were left when Deep Sync ran; one is left now');
    expect(listed(account(monthsPaid: 60, pending: 0)), isFalse,
        reason: 'taken in the blank month; the portal now shows a due date');
  });

  test('a closed account is matured only if it ran its term', () {
    expect(listed(account(monthsPaid: 60, closedAt: now)), isTrue);
    expect(listed(account(monthsPaid: 72, closedAt: now)), isTrue);
    expect(listed(account(monthsPaid: 23, closedAt: now)), isFalse,
        reason: 'closed early or transferred, not matured');
  });

  test('one account: about to mature, matured while blank, then continued',
      () async {
    final repo = MemoryAccountRepository();
    const blank = MaturedRow(
        accountNumber: '020000000001',
        customerName: 'TEST',
        denominationAmount: 3200,
        monthsPaid: 60);
    Future<List<RdAccount>> maturity(DateTime on) async =>
        AccountFilter.maturity.filter(
            [...await repo.all(), ...await repo.maturedSince(on)],
            on);

    await repo.replaceAll([account(monthsPaid: 59)]);
    expect(await maturity(DateTime(2026, 7, 30)), hasLength(1));

    await repo.recordMatured([blank], asOf: DateTime(2026, 8, 20));
    expect(await maturity(DateTime(2026, 8, 20)), hasLength(1));

    // Still on the portal seven weeks later: listed for as long as it is.
    await repo.recordMatured([blank], asOf: DateTime(2026, 9, 17));
    expect(await maturity(DateTime(2026, 9, 17)), hasLength(1));

    // The blank month is over and the portal shows a due date: continued.
    await repo.replaceAll([account(monthsPaid: 60)]);
    expect(await maturity(DateTime(2026, 10, 3)), isEmpty);
    final live = await repo.all();
    expect(live.single.isClosed, isFalse);
    expect(live.single.monthsPaid, 60);
  });
}
