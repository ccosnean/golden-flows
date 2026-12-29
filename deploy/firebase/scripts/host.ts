import { parseArgs } from "node:util";
import { deploy } from "./deploy.ts";
import { firebase, show } from "./firebase.ts";
import { setUpFrom } from "./set_up.ts";

const help = `The flows of your apps, on a site in your own Firebase project.

  goldenflows host login                      sign in to Firebase. It also needs: gcloud auth login
  goldenflows host setup <project> --owner <address>
                                              what the project is missing. With --yes it makes that
  goldenflows host deploy                     put the site there, or this version of it
      --only hosting,functions,storage        without the rules of a database that an app uses too

Run it in a folder only for the site: setup writes site.json there, and deploy reads it.
goldenflows host setup, without anything else, lists its options.
The guide: https://github.com/ccosnean/golden-flows/blob/main/deploy/firebase/README.md`;

/** `goldenflows host`. `gateway` is the function of the site, when it isn't the one this repo builds. */
export async function host(argv: readonly string[], gateway?: string): Promise<number> {
  const [command, ...args] = argv;
  const root = process.cwd();
  try {
    if (command === "setup") {
      await setUpFrom(args, root);
      return 0;
    }
    if (command === "deploy") {
      const { values } = parseArgs({ args, options: { only: { type: "string" } } });
      await deploy({
        root,
        show,
        ...(gateway !== undefined && { gateway }),
        ...(values.only !== undefined && { only: values.only }),
      });
      return 0;
    }
    if (command === "login") {
      return (await show(...firebase("login", ...args), root)).code;
    }
    console.log(help);
    return command === undefined || command === "--help" ? 0 : 2;
  } catch (error) {
    console.error((error as Error).message);
    return 1;
  }
}
