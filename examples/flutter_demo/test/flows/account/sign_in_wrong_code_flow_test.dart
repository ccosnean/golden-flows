import 'package:flutter_test/flutter_test.dart';
import 'package:golden_flows/golden_flows.dart';

import '../../support/shop.dart';

void main() {
  flowTest(
    'sign_in_wrong_code',
    title: 'Sign in: the code is wrong',
    kind: FlowKind.unhappy,
    tags: ['otp', 'rejected'],
    outcome: 'Still signed out. The same code can be typed again.',
    (tester, flow) async {
      await const FakeShop().open(flow, entry: 'Open the app, signed out');
      await flow.step('empty_form');
      await flow.enterText(find.byKey(named('email')), 'robin@example.com', into: 'Email');
      await flow.step('email_entered');
      await flow.tap(find.text('Continue'), 'Continue');
      await flow.step('code_sent');
      await flow.enterText(find.byKey(named('code')), '111111', into: 'Code');
      await flow.step('code_refused', problem: 'There is no way to ask for a new code.');
    },
  );
}
