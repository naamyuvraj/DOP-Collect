import 'package:dop_collect/data/account_repository.dart';
import 'package:dop_collect/data/portal/agent_list_parser.dart';
import 'package:dop_collect/models/rd_account.dart';
import 'package:flutter_test/flutter_test.dart';

/// An RD account that matures and closes just stops appearing in the portal's
/// "Agent Inquire and Update" listing — there is no status column and no
/// closure event to read. So absence from a sync that read EVERY page is the
/// only closure signal that exists.
///
/// It used to be thrown away: `replaceAll` was an upsert and nothing else ever
/// removed a row, so a closed account stayed in the book for good. It then aged
/// into a permanent defaulter (its next due date receding a month at a time,
/// its "arrears" growing by a full installment every month), kept its old short
/// code while a complete sync renumbered the live book around it, and sat in
/// the daily round for a customer who no longer had an account.
///
/// These tests pin the fix and — just as importantly — the caution it must not
/// lose: absence only means something when the walk actually finished.
void main() {
  RdAccount acct(String n, {int serial = 0, String name = ''}) => RdAccount(
        accountNumber: n,
        customerName: name.isEmpty ? 'C$n' : name,
        denominationAmount: 500,
        nextDueDate: DateTime(2026, 8, 1),
        monthsPaid: 10,
        serial: serial,
      );

  group('a complete sync is what closes an account', () {
    test('an account missing from a finished sync is closed and leaves the book',
        () async {
      final repo = MemoryAccountRepository();
      await repo.replaceAll([acct('A1'), acct('A2')], complete: true);

      // A2 matured and closed, so the portal no longer lists it.
      final merge = await repo.replaceAll([acct('A1')], complete: true);

      expect(merge.closed.map((a) => a.accountNumber), ['A2']);
      expect(merge.refused, isFalse);
      // Gone from every surface that asks about the live book.
      expect((await repo.all()).map((a) => a.accountNumber), ['A1']);
      expect(await repo.search('C'), hasLength(1));
      expect(await repo.count(), 1);
    });

    test('the closed row is kept, because its khata holds real money', () async {
      final repo = MemoryAccountRepository();
      await repo.replaceAll([acct('A1'), acct('A2')], complete: true);
      await repo.replaceAll([acct('A1')], complete: true);

      // `collections` rows point at this account number. Deleting it would
      // leave the agent with payments he made against no name at all.
      final a2 = await repo.byAccountNumber('A2');
      expect(a2, isNotNull);
      expect(a2!.isClosed, isTrue);
      expect(a2.closedAt, isNotNull);
    });

    test('closing drops the short code so it cannot collide with a live one',
        () async {
      final repo = MemoryAccountRepository();
      await repo.replaceAll([acct('A1', serial: 1), acct('A2', serial: 2)],
          complete: true);

      // A1 closes; the portal now lists A2 first, so a complete sync renumbers
      // it to #1 — the number A1 was still holding.
      await repo.replaceAll([acct('A2', serial: 1)], complete: true);

      expect((await repo.byAccountNumber('A1'))!.serial, 0,
          reason: 'a closed account must not answer to a live short code');
      expect((await repo.byAccountNumber('A2'))!.serial, 1);
    });
  });

  group('a sync that did not finish closes nothing', () {
    test('an account missing from a partial sync is left completely alone',
        () async {
      final repo = MemoryAccountRepository();
      await repo.replaceAll([acct('A1'), acct('A2')], complete: true);

      // A stalled walk holds only a PREFIX of the book. Reading absence there
      // as closure would close almost everyone.
      final merge = await repo.replaceAll([acct('A1')]);

      expect(merge.closed, isEmpty);
      expect(await repo.count(), 2);
      expect((await repo.byAccountNumber('A2'))!.isClosed, isFalse);
    });

    test('the default is the safe one — a caller must OPT IN to closing',
        () async {
      final repo = MemoryAccountRepository();
      await repo.replaceAll([acct('A1'), acct('A2')]);
      await repo.replaceAll([acct('A1')]); // no `complete:` at all
      expect(await repo.count(), 2);
    });
  });

  group('a closure is reversible', () {
    test('an account that reappears on the portal is live again', () async {
      final repo = MemoryAccountRepository();
      await repo.replaceAll([acct('A1'), acct('A2')], complete: true);
      await repo.replaceAll([acct('A1')], complete: true);
      expect((await repo.byAccountNumber('A2'))!.isClosed, isTrue);

      // The portal briefly dropped a row, or the account was reopened at the
      // counter. Either way, being listed means live — a wrong closure must
      // cost the agent one sync, never a customer.
      await repo.replaceAll([acct('A1'), acct('A2')], complete: true);

      expect((await repo.byAccountNumber('A2'))!.isClosed, isFalse);
      expect(await repo.count(), 2);
    });

    test('a later sync does not re-stamp an already-closed account', () async {
      final repo = MemoryAccountRepository();
      await repo.replaceAll([acct('A1'), acct('A2')], complete: true);
      await repo.replaceAll([acct('A1')], complete: true);
      final firstStamp = (await repo.byAccountNumber('A2'))!.closedAt;

      // Every sync from here on also fails to see A2. If each one refreshed the
      // date, the account would never age out of Matured Accounts — the
      // one-month window would restart on every sync, forever.
      final again = await repo.replaceAll([acct('A1')], complete: true);

      expect(again.closed, isEmpty,
          reason: 'it closed once; it is not news twice');
      expect((await repo.byAccountNumber('A2'))!.closedAt, firstStamp);
    });
  });

  group('the one-month window', () {
    test('is exactly one calendar month back, not thirty days', () {
      expect(maturedFrom(DateTime(2026, 8, 19)), DateTime(2026, 7, 19));
      // Across a year boundary.
      expect(maturedFrom(DateTime(2026, 1, 5)), DateTime(2025, 12, 5));
      // A short month. `DateTime(2026, 2, 31)` overflows to 3 MARCH, which is
      // LATER than the window should start, not earlier — so this used to hide
      // a recent closure rather than show it a little longer. The day is
      // clamped to the target month instead.
      expect(maturedFrom(DateTime(2026, 3, 31)), DateTime(2026, 2, 28));
      expect(maturedFrom(DateTime(2026, 3, 30)), DateTime(2026, 2, 28));
      expect(maturedFrom(DateTime(2024, 3, 31)), DateTime(2024, 2, 29),
          reason: 'leap February');
    });

    test('the window only ever moves forwards', () async {
      // The overflow made it non-monotonic: an account closed on 1 March was
      // listed on 29 March, GONE on the 30th and 31st, and back again on
      // 1 April. A record that reappears after vanishing reads as a bug in the
      // book, which is the one thing this list must never look like.
      final closed = DateTime(2026, 3, 1, 12);
      bool visible(DateTime today) => !closed.isBefore(maturedFrom(today));
      for (final day in [29, 30, 31]) {
        expect(visible(DateTime(2026, 3, day)), isTrue,
            reason: 'still inside the month on the ${day}th');
      }
      expect(visible(DateTime(2026, 4, 1)), isTrue);
      expect(visible(DateTime(2026, 4, 2)), isFalse,
          reason: 'one calendar month later, and it stays gone');
    });

    MaturedRow finished(String n) => MaturedRow(
        accountNumber: n,
        customerName: 'C',
        denominationAmount: 1000,
        monthsPaid: 60);

    test('lists what the portal still shows as finished, nothing else',
        () async {
      final repo = MemoryAccountRepository();
      await repo.replaceAll([acct('A1'), acct('A2'), acct('A3')],
          complete: true);
      final sync = DateTime(2026, 12, 1);
      // A2 finished and is still listed (blank due date); A3 vanished.
      await repo.replaceAll([acct('A1')], complete: true);
      await repo.recordMatured([finished('A2')], asOf: sync);

      expect((await repo.maturedSince(sync)).map((a) => a.accountNumber),
          ['A2'],
          reason: 'A3 is no longer on the portal; A1 is live');
    });

    test('a finished account drops off at the first sync it is gone from',
        () async {
      final repo = MemoryAccountRepository();
      await repo.replaceAll([acct('A1'), acct('A2')], complete: true);
      await repo.replaceAll([acct('A1')], complete: true);
      await repo.recordMatured([finished('A2')], asOf: DateTime(2026, 12, 1));

      // Next sync: paid out, the portal no longer lists it at all.
      expect(await repo.maturedSince(DateTime(2026, 12, 8)), isEmpty);
      // The row still exists — the khata needs it.
      expect(await repo.byAccountNumber('A2'), isNotNull);
    });
  });
}
