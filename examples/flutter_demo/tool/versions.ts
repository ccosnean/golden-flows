// The made-up history of the Corner Shop, told backwards: each version is the app as it is now
// without what came after it. The newest version is the code in this folder.
//
// All of it is on GitHub too, where publish.ts puts it. So pull requests are numbered there as they are here:
// one after the other, first those that were merged and then the open ones. 6 and 7 are closed there: GitHub
// closed them when the history was written anew, and they are 8 and 9 now.

import type { Work } from "./apps.ts";

export interface Edit {
  readonly file: string;
  /** As it is now. It has to be in the file exactly once. */
  readonly now: string;
  readonly before: string;
}

export interface Change {
  readonly message: string;
  readonly author: string;
  readonly date: string;
  readonly tag?: string;
  readonly live?: boolean;
  /** The description of its pull request. */
  readonly says?: string;
  /** What to undo to get the app from before this change. */
  readonly edits?: readonly Edit[];
  /** Files that didn't exist before it. */
  readonly added?: readonly string[];
  /** Files that it removed. */
  readonly removed?: Readonly<Record<string, string>>;
}

/**
 * The version that the shop on GitHub names, of itself and of the SDK. It isn't the one of this repo: every
 * commit there has it, so with another one the links of the demo lead nowhere until publish.ts put the shop there again.
 */
export const shopVersion = "0.4.0";

/** Where the shop is on GitHub, and where its flows can be seen. */
export const github = "https://github.com/ccosnean/corner-shop";
export const site = "https://goldenflows.web.app/demo/";

const cart = "lib/src/screens/cart_screen.dart";

/** Oldest first. */
export const changes: readonly Change[] = [
  {
    message: "Open the shop",
    author: "Robin Vale",
    date: "2026-09-07T10:12:00Z",
    tag: "v1.0.0",
  },
  {
    message: "Show what a product is (#1)",
    author: "Sam Osei",
    date: "2026-09-21T14:40:00Z",
    edits: [
      {
        file: "lib/src/screens/product_screen.dart",
        now: "              Text(product.description, style: text.bodyLarge),\n",
        before: "",
      },
    ],
  },
  {
    message: "Say why a payment failed (#2)",
    author: "Robin Vale",
    date: "2026-10-05T09:05:00Z",
    edits: [
      {
        file: cart,
        now: "if (_error case final String error) _Declined(error),",
        before: "if (_error != null) const _Declined('Something went wrong.'),",
      },
    ],
    added: ["test/flows/catalog/products_offline_flow_test.dart"],
  },
  {
    message: "Pay in 30 days, behind a flag (#3)",
    author: "Sam Osei",
    date: "2026-10-26T16:30:00Z",
    tag: "v1.1.0",
    live: true,
    edits: [
      {
        file: cart,
        now: "                if (shop.payLater)",
        before: "                if (false)",
      },
    ],
    added: ["test/flows/checkout/pay_later_flow_test.dart"],
  },
  {
    message: "A green shop, and no more welcome screen (#4)",
    author: "Robin Vale",
    date: "2026-11-16T11:20:00Z",
    edits: [
      { file: "lib/src/app.dart", now: "Color(0xFF1F6F54)", before: "Color(0xFF3355CC)" },
      {
        file: "lib/src/screens/products_screen.dart",
        now: "Text('Today in the shop')",
        before: "Text('Products')",
      },
    ],
    removed: {
      "test/flows/account/welcome_flow_test.dart": `import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:goldenflows/goldenflows.dart';

void main() {
  flowTest('welcome', title: 'Welcome screen', kind: FlowKind.happy, (tester, flow) async {
    flow.given({'account': 'signed out'});
    await flow.start(
      const MaterialApp(
        debugShowCheckedModeBanner: false,
        home: Scaffold(body: Center(child: Text('Welcome to Corner Shop'))),
      ),
      entry: 'Open the app for the first time',
    );
    await flow.step('welcome');
  });
}
`,
    },
  },
  {
    message: "Explain the sign-in code (#5)",
    says: "```flows\naccount/*: The code screen says where the code went\n```",
    author: "Kit Moreau",
    date: "2026-12-14T13:55:00Z",
    edits: [
      {
        file: "lib/src/screens/sign_in_screen.dart",
        // biome-ignore lint/suspicious/noTemplateCurlyInString: it is Dart
        now: "'We sent a $_codeLength digit code to ${_email.text}.'",
        before: "'Enter the code.'",
      },
    ],
  },
];

/** Work that isn't on the main branch. */
export interface PullRequest extends Work {
  readonly number: number;
  readonly title: string;
  readonly author: string;
  readonly date: string;
  /** The message of the change on the main branch it started from. */
  readonly from: string;
  /** Its description, which says what it means to change. */
  readonly says: string;
}

/** Adds a line to the cart, above the total. */
export const deliveryLine = {
  file: cart,
  find: "                const Divider(),\n",
  with: `                const Divider(),
                Row(
                  children: [
                    Expanded(child: Text('Delivery', style: theme.textTheme.bodyLarge)),
                    Text('Free', style: theme.textTheme.bodyLarge),
                  ],
                ),
`,
};

export const pulls: readonly PullRequest[] = [
  {
    // It means to change a title, and changes nearly every flow: what a reviewer has to see at once.
    number: 8,
    title: "Warmer words in the shop",
    author: "Kit Moreau",
    date: "2026-12-16T09:30:00Z",
    from: "A green shop, and no more welcome screen (#4)",
    says: "Kinder titles.\n\n```flows\ncatalog/*: The shop has a warmer title\n```",
    edits: [
      {
        file: "lib/src/screens/products_screen.dart",
        find: "Text('Today in the shop')",
        with: "Text('Fresh today')",
      },
    ],
    removed: ["test/flows/catalog/products_empty_flow_test.dart"],
  },
  {
    number: 9,
    title: "Say what delivery costs",
    author: "Sam Osei",
    date: "2026-12-21T15:10:00Z",
    from: "Explain the sign-in code (#5)",
    says: "```flows\ncheckout/*: The cart says what delivery costs\n```",
    edits: [deliveryLine],
    added: {
      "test/flows/checkout/keep_shopping_flow_test.dart": `import 'package:flutter_test/flutter_test.dart';
import 'package:goldenflows/goldenflows.dart';

import '../../support/shop.dart';

void main() {
  flowTest(
    'keep_shopping',
    title: 'Cart: look around before paying',
    kind: FlowKind.happy,
    tags: ['payment'],
    (tester, flow) async {
      await const FakeShop(signedIn: true).open(flow, entry: 'Open the app');
      await flow.step('products');
      await flow.tap(find.text('Sourdough bread'), 'Sourdough bread');
      await flow.step('product');
      await flow.tap(find.text('Add to cart'), 'Add to cart');
      await flow.step('added_to_cart');
      await flow.tap(find.byTooltip('Back'), 'Back', description: 'Go back');
      await flow.step('products_with_cart');
      await flow.tap(find.byTooltip('Cart'), 'Cart', description: 'Tap the cart');
      await flow.step('cart');
    },
  );
}
`,
    },
  },
];
