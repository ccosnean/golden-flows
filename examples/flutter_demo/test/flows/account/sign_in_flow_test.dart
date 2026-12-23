import 'package:flutter_test/flutter_test.dart';
import 'package:golden_flows/golden_flows.dart';

import '../../support/shop.dart';

void main() {
  flowTest('sign_in', title: 'Sign in with an email code', kind: FlowKind.happy, tags: ['otp'], (
    tester,
    flow,
  ) async {
    await const FakeShop().open(flow, entry: 'Open the app, signed out');
    await flow.step('empty_form', note: 'Continue is off until there is an email.');
    await flow.enterText(find.byKey(named('email')), 'robin@example.com', into: 'Email');
    await flow.step('email_entered');
    await flow.tap(find.text('Continue'), 'Continue');
    await flow.step('code_sent');
    await flow.enterText(find.byKey(named('code')), FakeShop.code, into: 'Code');
    await flow.step('products', note: 'The sixth digit signs in: there is no button to tap.');
  });
}
