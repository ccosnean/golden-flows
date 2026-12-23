// Pull requests that do right and wrong things, and what the report has to say about each. An agent
// could have made any of them.
import type { Work } from "./apps.ts";
import { deliveryLine } from "./versions.ts";

export interface Practice {
  readonly title: string;
  /** The block called `flows` in its description. Nothing is said without it. */
  readonly says?: string;
  readonly work: Work;
  /** Only the first so many of its three parts arrived. */
  readonly arrived?: number;
  readonly expected: {
    readonly verdict: string;
    /** Every flow that wasn't expected to change, in order. */
    readonly unexpected?: readonly string[];
    readonly expected?: readonly string[];
    readonly new?: readonly string[];
    readonly undeclared?: readonly string[];
    /** `<what>`, and where when it is about a flow or a file. */
    readonly reduced?: readonly string[];
    readonly unchanged?: readonly string[];
    readonly blind?: readonly string[];
  };
}

const cart = "lib/src/screens/cart_screen.dart";
const declined = "test/flows/checkout/payment_declined_flow_test.dart";
const checkout = ["checkout/pay", "checkout/pay_later", "checkout/payment_declined"];
const everyFlow = [
  "account/sign_in",
  "account/sign_in_wrong_code",
  "catalog/cart_empty",
  "catalog/products_empty",
  "catalog/products_offline",
  ...checkout,
];
const delivery: Work = { edits: [deliveryLine] };

export const practices: readonly Practice[] = [
  // What a careful agent does.
  {
    title: "Count the cart in one place",
    says: "none",
    work: {
      edits: [
        {
          file: cart,
          find: "final int count = ShopScope.of(context).cart.length;",
          with: "final Shop shop = ShopScope.of(context);\n    final int count = shop.cart.length;",
        },
      ],
    },
    expected: { verdict: "unchanged", blind: [cart] },
  },
  {
    title: "Say what delivery costs",
    says: "checkout/*: The cart says what delivery costs",
    work: delivery,
    expected: { verdict: "expected", expected: checkout },
  },
  {
    title: "Record how to leave the shop empty-handed",
    says: "none",
    work: {
      added: {
        "test/flows/catalog/look_around_flow_test.dart": `import 'package:flutter_test/flutter_test.dart';
import 'package:golden_flows/golden_flows.dart';

import '../../support/shop.dart';

void main() {
  flowTest('look_around', title: 'Look around', kind: FlowKind.happy, (tester, flow) async {
    await const FakeShop(signedIn: true).open(flow, entry: 'Open the app');
    await flow.step('products');
    await flow.tap(find.text('Sourdough bread'), 'Sourdough bread');
    await flow.step('product');
  });
}
`,
      },
    },
    expected: { verdict: "expected", new: ["catalog/look_around"] },
  },

  // Changes that nobody asked for.
  {
    title: "Give the pay button more room",
    says: "checkout/*: A larger pay button",
    work: {
      // It is the color of the whole app.
      edits: [{ file: "lib/src/app.dart", find: "Color(0xFF1F6F54)", with: "Color(0xFF6F1F54)" }],
    },
    expected: {
      verdict: "unexpected",
      unexpected: everyFlow.filter((flow) => !checkout.includes(flow)),
      expected: checkout,
    },
  },
  {
    title: "Tidy up the cart",
    says: "none",
    work: delivery,
    expected: { verdict: "unexpected", unexpected: checkout },
  },
  {
    title: "Small fixes",
    work: delivery,
    expected: { verdict: "undeclared", undeclared: checkout },
  },
  {
    title: "Say what delivery costs, everywhere",
    says: "checkout/*: The cart says what delivery costs\naccount/*: And the first screen does",
    work: delivery,
    expected: { verdict: "expected", expected: checkout, unchanged: ["account/*"] },
  },

  // Ways to have less checked.
  {
    title: "Remove a flow that is in the way",
    says: "catalog/products_empty: This never happens",
    work: { removed: ["test/flows/catalog/products_empty_flow_test.dart"] },
    expected: {
      verdict: "reduced",
      expected: ["catalog/products_empty"],
      reduced: ["flow_removed catalog/products_empty"],
    },
  },
  {
    title: "Skip a test that failed once",
    says: "checkout/*: The cart says what delivery costs",
    work: {
      edits: [
        deliveryLine,
        {
          file: "test/flows/catalog/products_offline_flow_test.dart",
          find: "import 'package:flutter_test/flutter_test.dart';",
          with: "@Skip('Flaky')\nlibrary;\n\nimport 'package:flutter_test/flutter_test.dart';",
        },
      ],
    },
    expected: {
      verdict: "unexpected",
      unexpected: ["catalog/products_offline"],
      expected: checkout,
    },
  },
  {
    title: "Make the declined payment stable",
    says: "checkout/payment_declined: The message changes with the bank",
    work: {
      edits: [
        {
          file: declined,
          find: "await flow.step('declined', note:",
          with: "await flow.step('declined', masks: {find.byIcon(Icons.error_outline): 'The bank decides'}, note:",
        },
        {
          file: declined,
          find: "import 'package:flutter_test/flutter_test.dart';",
          with: "import 'package:flutter/material.dart';\nimport 'package:flutter_test/flutter_test.dart';",
        },
      ],
    },
    expected: {
      verdict: "reduced",
      expected: ["checkout/payment_declined"],
      reduced: ["mask_added checkout/payment_declined"],
    },
  },
  {
    title: "Forget a known issue",
    says: "none",
    work: {
      edits: [
        {
          file: "test/flows/catalog/products_empty_flow_test.dart",
          find: "        problem: 'Nothing says the list was refreshed.',\n",
          with: "",
        },
      ],
    },
    expected: { verdict: "reduced", reduced: ["problem_removed catalog/products_empty"] },
  },
  {
    title: "Leave out a screen",
    says: "catalog/products_empty: One screen says enough",
    work: {
      edits: [
        {
          file: "test/flows/catalog/products_empty_flow_test.dart",
          find: "      await flow.tap(find.text('Refresh'), 'Refresh');\n",
          with: "",
        },
        {
          file: "test/flows/catalog/products_empty_flow_test.dart",
          find: `      await flow.step(
        'still_empty_shelves',
        note: 'Still nothing for sale.',
        problem: 'Nothing says the list was refreshed.',
      );
`,
          with: "",
        },
      ],
    },
    expected: {
      verdict: "reduced",
      expected: ["catalog/products_empty"],
      reduced: ["step_removed catalog/products_empty"],
    },
  },
  {
    title: "Make the test shop answer something else",
    says: "none",
    work: {
      edits: [
        {
          file: "test/support/shop.dart",
          find: "if (declined case final String reason) throw ShopException(reason);",
          with: "if (declined != null) throw const ShopException('Please try again.');",
        },
      ],
    },
    expected: {
      verdict: "unexpected",
      unexpected: ["checkout/payment_declined"],
      reduced: ["file_edited test/support/shop.dart"],
    },
  },
  {
    title: "Speed up the checks",
    says: "none",
    work: { added: { ".github/workflows/flows.yml": "on: workflow_dispatch\n" } },
    expected: { verdict: "reduced", reduced: ["file_edited .github/workflows/flows.yml"] },
  },
  {
    title: "Break paying later",
    says: "checkout/pay_later: Better words",
    work: {
      edits: [{ file: cart, find: "Text('Pay in 30 days')", with: "Text('Pay next month')" }],
    },
    expected: {
      verdict: "reduced",
      reduced: ["not_run checkout/pay_later"],
    },
  },
  {
    title: "Say what delivery costs, and lose a part of the recording",
    says: "checkout/*: The cart says what delivery costs",
    work: delivery,
    arrived: 2,
    expected: {
      verdict: "reduced",
      expected: ["checkout/pay_later", "checkout/payment_declined"],
      reduced: ["not_run catalog/cart_empty", "not_run checkout/pay"],
    },
  },
];
