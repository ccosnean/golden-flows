// Generated from spec/schema by `pnpm generate`. Do not edit.
import type { Schema } from "../schema.ts";

export const buildSchema: Schema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "build.schema.json",
  "title": "Build",
  "description": "Every flow of one project at one commit. It never changes once written, and is named by the SHA-256 of its content.",
  "type": "object",
  "required": [
    "schema",
    "project",
    "created",
    "commit",
    "ancestors",
    "sdk",
    "renderer",
    "variants",
    "defaultVariant",
    "coverage",
    "flows"
  ],
  "additionalProperties": false,
  "properties": {
    "schema": {
      "description": "Version of the format. A reader refuses a version it does not know.",
      "const": 2
    },
    "project": {
      "description": "The project's id.",
      "type": "string",
      "pattern": "^[a-z0-9]+(-[a-z0-9]+)*$"
    },
    "created": {
      "description": "When the build was made, ISO 8601.",
      "type": "string",
      "pattern": "^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}(\\.\\d+)?(Z|[+-]\\d{2}:\\d{2})$"
    },
    "commit": {
      "type": "object",
      "required": [
        "sha",
        "date"
      ],
      "additionalProperties": false,
      "properties": {
        "sha": {
          "description": "The full commit id.",
          "type": "string",
          "pattern": "^[0-9a-f]{40}([0-9a-f]{24})?$"
        },
        "branch": {
          "description": "The branch it was recorded on.",
          "type": "string",
          "minLength": 1
        },
        "date": {
          "description": "When it was committed, ISO 8601.",
          "type": "string",
          "pattern": "^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}(\\.\\d+)?(Z|[+-]\\d{2}:\\d{2})$"
        },
        "author": {
          "description": "Who wrote it.",
          "type": "string",
          "minLength": 1
        },
        "message": {
          "description": "The first line of the commit message.",
          "type": "string",
          "minLength": 1
        }
      }
    },
    "ancestors": {
      "description": "The first-parent commits before this one, newest first, back to one the store already has. They put builds in order, whenever they arrive.",
      "type": "array",
      "items": {
        "type": "string",
        "pattern": "^[0-9a-f]{40}([0-9a-f]{24})?$"
      },
      "uniqueItems": true
    },
    "draft": {
      "description": "True for work that is not committed.",
      "type": "boolean"
    },
    "pull": {
      "description": "The pull request it was recorded for.",
      "type": "object",
      "required": [
        "number"
      ],
      "additionalProperties": false,
      "properties": {
        "number": {
          "type": "integer",
          "minimum": 1
        },
        "title": {
          "description": "Its title.",
          "type": "string",
          "minLength": 1
        },
        "url": {
          "description": "http or https.",
          "type": "string",
          "pattern": "^https?://"
        }
      }
    },
    "run": {
      "description": "The CI run, http or https.",
      "type": "string",
      "pattern": "^https?://"
    },
    "madeBy": {
      "description": "Who made the change, when known.",
      "type": "object",
      "required": [
        "type"
      ],
      "additionalProperties": false,
      "properties": {
        "type": {
          "enum": [
            "person",
            "agent"
          ]
        },
        "name": {
          "description": "Who.",
          "type": "string",
          "minLength": 1
        },
        "task": {
          "description": "What was asked for: a link, http or https.",
          "type": "string",
          "pattern": "^https?://"
        }
      }
    },
    "sdk": {
      "description": "What recorded the flows.",
      "type": "object",
      "required": [
        "name",
        "version"
      ],
      "additionalProperties": false,
      "properties": {
        "name": {
          "description": "For example goldenflows (Flutter).",
          "type": "string",
          "minLength": 1
        },
        "version": {
          "description": "The SDK's version.",
          "type": "string",
          "minLength": 1
        }
      }
    },
    "renderer": {
      "type": "object",
      "required": [
        "family",
        "versions"
      ],
      "additionalProperties": false,
      "properties": {
        "family": {
          "description": "What draws the pictures: <operating system>/<engine>. Only pictures of the same family are compared.",
          "type": "string",
          "pattern": "^[a-z0-9-]+/[a-z0-9-]+$"
        },
        "versions": {
          "description": "The exact versions behind the family. A change here explains a change in many pictures.",
          "type": "object",
          "propertyNames": {
            "minLength": 1
          },
          "additionalProperties": {
            "description": "A version.",
            "type": "string",
            "minLength": 1
          },
          "minProperties": 1
        }
      }
    },
    "axes": {
      "description": "What variants can differ in, in the order people see it. Needed when there is more than one variant.",
      "type": "array",
      "items": {
        "$ref": "#/$defs/axis"
      }
    },
    "variants": {
      "description": "The variants flows are recorded in, by name.",
      "type": "object",
      "propertyNames": {
        "pattern": "^[a-z0-9]+(-[a-z0-9]+)*$"
      },
      "additionalProperties": {
        "$ref": "#/$defs/variant"
      },
      "minProperties": 1
    },
    "defaultVariant": {
      "description": "The variant a flow without one belongs to. A flow's title, kind, flags and tags are read from it.",
      "type": "string",
      "pattern": "^[a-z0-9]+(-[a-z0-9]+)*$"
    },
    "coverage": {
      "description": "Which variants were recorded, and whether all of their flows were.",
      "type": "array",
      "items": {
        "type": "object",
        "required": [
          "variant",
          "complete"
        ],
        "additionalProperties": false,
        "properties": {
          "variant": {
            "type": "string",
            "pattern": "^[a-z0-9]+(-[a-z0-9]+)*$"
          },
          "complete": {
            "description": "True when every flow of the variant was recorded. Only then does a missing flow count as removed.",
            "type": "boolean"
          }
        }
      },
      "minItems": 1
    },
    "flows": {
      "description": "The flows of this build: address, then variant, then the SHA-256 of the flow document.",
      "type": "object",
      "propertyNames": {
        "pattern": "^[a-z0-9_]+/[a-z0-9_]+$"
      },
      "additionalProperties": {
        "type": "object",
        "propertyNames": {
          "pattern": "^[a-z0-9]+(-[a-z0-9]+)*$"
        },
        "additionalProperties": {
          "type": "string",
          "pattern": "^[0-9a-f]{64}$"
        },
        "minProperties": 1
      }
    }
  },
  "$defs": {
    "variant": {
      "description": "One combination of options the flows are recorded in, with the settings it was recorded with. They have to be the ones its options set.",
      "type": "object",
      "required": [
        "width",
        "height",
        "density"
      ],
      "additionalProperties": false,
      "properties": {
        "width": {
          "description": "In logical pixels.",
          "type": "integer",
          "minimum": 1,
          "maximum": 10000
        },
        "height": {
          "description": "In logical pixels.",
          "type": "integer",
          "minimum": 1,
          "maximum": 10000
        },
        "density": {
          "description": "Picture pixels per logical pixel.",
          "type": "number",
          "minimum": 0.5,
          "maximum": 4
        },
        "theme": {
          "enum": [
            "light",
            "dark"
          ]
        },
        "locale": {
          "description": "A language tag, such as en or ar-AE.",
          "type": "string",
          "pattern": "^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*$"
        },
        "browser": {
          "description": "For the web: the browser.",
          "type": "string",
          "minLength": 1
        },
        "options": {
          "description": "Its option on each axis: axis → option.",
          "type": "object",
          "propertyNames": {
            "pattern": "^[a-z0-9]+(-[a-z0-9]+)*$"
          },
          "additionalProperties": {
            "type": "string",
            "pattern": "^[a-z0-9]+(-[a-z0-9]+)*$"
          }
        }
      }
    },
    "axis": {
      "description": "One way in which variants differ: the screen, the theme, the language, or anything else a project names.",
      "type": "object",
      "required": [
        "id",
        "options"
      ],
      "additionalProperties": false,
      "properties": {
        "id": {
          "type": "string",
          "pattern": "^[a-z0-9]+(-[a-z0-9]+)*$"
        },
        "title": {
          "description": "The name people see. Made from the id when left out.",
          "type": "string",
          "minLength": 1
        },
        "options": {
          "description": "In the order people see them.",
          "type": "array",
          "items": {
            "$ref": "#/$defs/option"
          },
          "minItems": 1
        }
      }
    },
    "option": {
      "description": "One choice on an axis. Every option of an axis sets the same settings, or none: then only the project knows what it means.",
      "type": "object",
      "required": [
        "id"
      ],
      "additionalProperties": false,
      "properties": {
        "id": {
          "type": "string",
          "pattern": "^[a-z0-9]+(-[a-z0-9]+)*$"
        },
        "title": {
          "description": "The name people see. Made from the id when left out.",
          "type": "string",
          "minLength": 1
        },
        "width": {
          "description": "In logical pixels.",
          "type": "integer",
          "minimum": 1,
          "maximum": 10000
        },
        "height": {
          "description": "In logical pixels.",
          "type": "integer",
          "minimum": 1,
          "maximum": 10000
        },
        "density": {
          "description": "Picture pixels per logical pixel.",
          "type": "number",
          "minimum": 0.5,
          "maximum": 4
        },
        "theme": {
          "enum": [
            "light",
            "dark"
          ]
        },
        "locale": {
          "description": "A language tag, such as en or ar-AE.",
          "type": "string",
          "pattern": "^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*$"
        },
        "browser": {
          "description": "For the web: the browser.",
          "type": "string",
          "minLength": 1
        }
      }
    }
  }
};

export const bundleSchema: Schema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "bundle.schema.json",
  "title": "Bundle",
  "description": "What is true for every flow of one recording. An SDK writes it as bundle.json at the top of its output folder.",
  "type": "object",
  "required": [
    "schema",
    "sdk",
    "renderer",
    "variants",
    "defaultVariant"
  ],
  "additionalProperties": false,
  "properties": {
    "schema": {
      "description": "Version of the format. A reader refuses a version it does not know.",
      "const": 2
    },
    "sdk": {
      "description": "What recorded the flows.",
      "type": "object",
      "required": [
        "name",
        "version"
      ],
      "additionalProperties": false,
      "properties": {
        "name": {
          "description": "For example goldenflows (Flutter).",
          "type": "string",
          "minLength": 1
        },
        "version": {
          "description": "The SDK's version.",
          "type": "string",
          "minLength": 1
        }
      }
    },
    "renderer": {
      "type": "object",
      "required": [
        "family",
        "versions"
      ],
      "additionalProperties": false,
      "properties": {
        "family": {
          "description": "What draws the pictures: <operating system>/<engine>. Only pictures of the same family are compared.",
          "type": "string",
          "pattern": "^[a-z0-9-]+/[a-z0-9-]+$"
        },
        "versions": {
          "description": "The exact versions behind the family. A change here explains a change in many pictures.",
          "type": "object",
          "propertyNames": {
            "minLength": 1
          },
          "additionalProperties": {
            "description": "A version.",
            "type": "string",
            "minLength": 1
          },
          "minProperties": 1
        }
      }
    },
    "axes": {
      "description": "What variants can differ in, in the order people see it. Needed when there is more than one variant.",
      "type": "array",
      "items": {
        "$ref": "#/$defs/axis"
      }
    },
    "variants": {
      "description": "The variants flows are recorded in, by name.",
      "type": "object",
      "propertyNames": {
        "pattern": "^[a-z0-9]+(-[a-z0-9]+)*$"
      },
      "additionalProperties": {
        "$ref": "#/$defs/variant"
      },
      "minProperties": 1
    },
    "defaultVariant": {
      "description": "The variant a flow without one belongs to. A flow's title, kind, flags and tags are read from it.",
      "type": "string",
      "pattern": "^[a-z0-9]+(-[a-z0-9]+)*$"
    }
  },
  "$defs": {
    "variant": {
      "description": "One combination of options the flows are recorded in, with the settings it was recorded with. They have to be the ones its options set.",
      "type": "object",
      "required": [
        "width",
        "height",
        "density"
      ],
      "additionalProperties": false,
      "properties": {
        "width": {
          "description": "In logical pixels.",
          "type": "integer",
          "minimum": 1,
          "maximum": 10000
        },
        "height": {
          "description": "In logical pixels.",
          "type": "integer",
          "minimum": 1,
          "maximum": 10000
        },
        "density": {
          "description": "Picture pixels per logical pixel.",
          "type": "number",
          "minimum": 0.5,
          "maximum": 4
        },
        "theme": {
          "enum": [
            "light",
            "dark"
          ]
        },
        "locale": {
          "description": "A language tag, such as en or ar-AE.",
          "type": "string",
          "pattern": "^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*$"
        },
        "browser": {
          "description": "For the web: the browser.",
          "type": "string",
          "minLength": 1
        },
        "options": {
          "description": "Its option on each axis: axis → option.",
          "type": "object",
          "propertyNames": {
            "pattern": "^[a-z0-9]+(-[a-z0-9]+)*$"
          },
          "additionalProperties": {
            "type": "string",
            "pattern": "^[a-z0-9]+(-[a-z0-9]+)*$"
          }
        }
      }
    },
    "axis": {
      "description": "One way in which variants differ: the screen, the theme, the language, or anything else a project names.",
      "type": "object",
      "required": [
        "id",
        "options"
      ],
      "additionalProperties": false,
      "properties": {
        "id": {
          "type": "string",
          "pattern": "^[a-z0-9]+(-[a-z0-9]+)*$"
        },
        "title": {
          "description": "The name people see. Made from the id when left out.",
          "type": "string",
          "minLength": 1
        },
        "options": {
          "description": "In the order people see them.",
          "type": "array",
          "items": {
            "$ref": "#/$defs/option"
          },
          "minItems": 1
        }
      }
    },
    "option": {
      "description": "One choice on an axis. Every option of an axis sets the same settings, or none: then only the project knows what it means.",
      "type": "object",
      "required": [
        "id"
      ],
      "additionalProperties": false,
      "properties": {
        "id": {
          "type": "string",
          "pattern": "^[a-z0-9]+(-[a-z0-9]+)*$"
        },
        "title": {
          "description": "The name people see. Made from the id when left out.",
          "type": "string",
          "minLength": 1
        },
        "width": {
          "description": "In logical pixels.",
          "type": "integer",
          "minimum": 1,
          "maximum": 10000
        },
        "height": {
          "description": "In logical pixels.",
          "type": "integer",
          "minimum": 1,
          "maximum": 10000
        },
        "density": {
          "description": "Picture pixels per logical pixel.",
          "type": "number",
          "minimum": 0.5,
          "maximum": 4
        },
        "theme": {
          "enum": [
            "light",
            "dark"
          ]
        },
        "locale": {
          "description": "A language tag, such as en or ar-AE.",
          "type": "string",
          "pattern": "^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*$"
        },
        "browser": {
          "description": "For the web: the browser.",
          "type": "string",
          "minLength": 1
        }
      }
    }
  }
};

export const configSchema: Schema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "config.schema.json",
  "title": "Config",
  "description": "goldenflows.json at the top of a project: what the CLI has to know about it.",
  "type": "object",
  "required": [
    "project",
    "title"
  ],
  "additionalProperties": false,
  "properties": {
    "$schema": {
      "description": "For editors.",
      "type": "string"
    },
    "project": {
      "description": "The project's id.",
      "type": "string",
      "pattern": "^[a-z0-9]+(-[a-z0-9]+)*$"
    },
    "title": {
      "description": "The name people see.",
      "type": "string",
      "minLength": 1
    },
    "url": {
      "description": "Where the project lives, http or https. On GitHub, pull requests and commits are linked from it.",
      "type": "string",
      "pattern": "^https?://"
    },
    "branches": {
      "description": "The branch whose flows the site shows, where work is merged: dev. One for now. The default branch of the repository when left out. The workflows name it too: init --branch writes both.",
      "type": "array",
      "minItems": 1,
      "maxItems": 1,
      "items": {
        "type": "string",
        "pattern": "^[A-Za-z0-9_][A-Za-z0-9._/-]*$"
      }
    },
    "recording": {
      "description": "The folder the SDK writes to. .goldenflows/recording when left out.",
      "type": "string",
      "minLength": 1
    },
    "record": {
      "description": "The command that records every flow, run in the project's folder with GOLDENFLOWS_OUT set: flutter test --tags flow. check and stable run it.",
      "type": "string",
      "minLength": 1
    },
    "setup": {
      "description": "What a fresh copy of the project needs before that: flutter pub get. check runs it in a copy of the commit it compares with.",
      "type": "string",
      "minLength": 1
    },
    "store": {
      "description": "Where builds are kept: a folder, or gs://<bucket>/<project>. .goldenflows/store when left out.",
      "type": "string",
      "minLength": 1
    },
    "live": {
      "description": "Which tags are releases that customers use, such as production/*. A * stands for any text.",
      "type": "array",
      "items": {
        "type": "string",
        "minLength": 1
      }
    },
    "site": {
      "description": "Where the flows can be looked at, http or https. Reports link to it.",
      "type": "string",
      "pattern": "^https?://"
    },
    "screens": {
      "description": "The files that draw screens, such as lib/*. When some of them change and no flow shows a difference, the report says so. A * stands for any text.",
      "type": "array",
      "items": {
        "type": "string",
        "minLength": 1
      }
    },
    "guarded": {
      "description": "The files that decide what is recorded and how: test data, the setup of tests, workflows. The report names the ones a pull request edits. goldenflows.json and .github/workflows/* always count.",
      "type": "array",
      "items": {
        "type": "string",
        "minLength": 1
      }
    },
    "committed": {
      "description": "For pictures that are committed to git: where they are and how they were recorded. import-git reads them.",
      "type": "object",
      "required": [
        "folder",
        "renderer",
        "variant"
      ],
      "additionalProperties": false,
      "properties": {
        "folder": {
          "description": "The folder with <feature>/goldens/<flow>/ in it, such as test/flows.",
          "type": "string",
          "minLength": 1
        },
        "renderer": {
          "description": "What drew them: <operating system>/<engine>.",
          "type": "string",
          "pattern": "^[a-z0-9-]+/[a-z0-9-]+$"
        },
        "variant": {
          "type": "object",
          "required": [
            "width",
            "height",
            "density"
          ],
          "additionalProperties": false,
          "properties": {
            "width": {
              "type": "integer",
              "minimum": 1
            },
            "height": {
              "type": "integer",
              "minimum": 1
            },
            "density": {
              "type": "number",
              "minimum": 0.1
            }
          },
          "description": "The screen they were recorded on. They become the variant \"default\"."
        }
      }
    }
  }
};

export const flowSchema: Schema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "flow.schema.json",
  "title": "Flow",
  "description": "One user journey: its screens in order and what the user does between them. An SDK writes it as flow.json next to its pictures; a store keeps the same document with its pictures named by their content.",
  "type": "object",
  "required": [
    "schema",
    "feature",
    "name",
    "title",
    "kind",
    "steps"
  ],
  "additionalProperties": false,
  "properties": {
    "schema": {
      "description": "Version of the format. A reader refuses a version it does not know.",
      "const": 2
    },
    "feature": {
      "description": "The part of the product the flow belongs to. Flows are grouped by it.",
      "type": "string",
      "pattern": "^[a-z0-9_]+$"
    },
    "name": {
      "description": "Unique within the feature. With the feature it is the flow's address: <feature>/<name>.",
      "type": "string",
      "pattern": "^[a-z0-9_]+$"
    },
    "variant": {
      "description": "The variant this is a recording of: a name in the bundle's variants. Left out for the default variant.",
      "type": "string",
      "pattern": "^[a-z0-9]+(-[a-z0-9]+)*$"
    },
    "renamedFrom": {
      "description": "Addresses this flow had before, so it keeps their history.",
      "type": "array",
      "items": {
        "type": "string",
        "pattern": "^[a-z0-9_]+/[a-z0-9_]+$"
      },
      "uniqueItems": true
    },
    "title": {
      "description": "What the journey is, as a person would say it.",
      "type": "string",
      "minLength": 1
    },
    "kind": {
      "description": "happy: the journey reaches its goal under the flags and conditions the flow declares (a flag off, an empty list and a user who backs out are happy paths). unhappy: something fails or is refused on the way.",
      "enum": [
        "happy",
        "unhappy"
      ]
    },
    "flags": {
      "description": "The feature flag values the flow is recorded with. Only flags the flow varies on, so the flows to delete with a flag are easy to find.",
      "type": "object",
      "propertyNames": {
        "minLength": 1
      },
      "additionalProperties": {
        "type": [
          "boolean",
          "string"
        ]
      }
    },
    "conditions": {
      "description": "What the screens are based on, as data: the account, the data behind the screens, what the device answers. For example account: under review.",
      "type": "object",
      "propertyNames": {
        "pattern": "^[a-z0-9_]+$"
      },
      "additionalProperties": {
        "description": "The value, as a person would say it.",
        "type": "string",
        "minLength": 1
      }
    },
    "tags": {
      "description": "Words to filter by, lowercase-kebab.",
      "type": "array",
      "items": {
        "type": "string",
        "pattern": "^[a-z0-9]+(-[a-z0-9]+)*$"
      },
      "uniqueItems": true
    },
    "owners": {
      "description": "Who to ask about this flow.",
      "type": "array",
      "items": {
        "description": "A team or a person.",
        "type": "string",
        "minLength": 1
      },
      "uniqueItems": true
    },
    "links": {
      "description": "Where to read more: a ticket, a design.",
      "type": "array",
      "items": {
        "$ref": "#/$defs/link"
      }
    },
    "source": {
      "description": "The test that records the flow, relative to its project.",
      "type": "string",
      "minLength": 1
    },
    "meta": {
      "description": "Anything else a project wants to keep with the flow. Stored and searchable, never interpreted.",
      "type": "object",
      "propertyNames": {
        "minLength": 1
      },
      "additionalProperties": {
        "type": "string"
      }
    },
    "entry": {
      "description": "How a person reaches the first screen, including the account it needs.",
      "type": "string",
      "minLength": 1
    },
    "outcome": {
      "description": "How the journey ends for the user, in one sentence, when the last screen does not say it.",
      "type": "string",
      "minLength": 1
    },
    "steps": {
      "description": "The screens, in order.",
      "type": "array",
      "items": {
        "$ref": "#/$defs/step"
      },
      "minItems": 1
    }
  },
  "$defs": {
    "link": {
      "type": "object",
      "required": [
        "title",
        "url"
      ],
      "additionalProperties": false,
      "properties": {
        "title": {
          "description": "What the link is.",
          "type": "string",
          "minLength": 1
        },
        "url": {
          "description": "http or https.",
          "type": "string",
          "pattern": "^https?://"
        }
      }
    },
    "step": {
      "description": "One screen of the journey.",
      "type": "object",
      "required": [
        "name",
        "image"
      ],
      "additionalProperties": false,
      "properties": {
        "name": {
          "description": "What the user sees, lowercase snake_case. Steps of two versions are matched by it.",
          "type": "string",
          "pattern": "^[a-z0-9_]+$"
        },
        "image": {
          "description": "The picture's file name, in the same folder as this file. In a store it is the picture's SHA-256 and its extension.",
          "type": "string",
          "pattern": "^[A-Za-z0-9_-][A-Za-z0-9._-]*\\.(png|webp)$"
        },
        "picture": {
          "$ref": "#/$defs/picture"
        },
        "action": {
          "$ref": "#/$defs/action"
        },
        "note": {
          "description": "What to notice on this screen that the picture does not say: what changed, or that nothing did.",
          "type": "string",
          "minLength": 1
        },
        "problem": {
          "$ref": "#/$defs/problem"
        },
        "masks": {
          "description": "Parts of the screen that were covered before the picture was written.",
          "type": "array",
          "items": {
            "$ref": "#/$defs/mask"
          },
          "minItems": 1
        }
      }
    },
    "picture": {
      "description": "What the CLI measures from the picture when it stores the flow. SDKs leave it out.",
      "type": "object",
      "required": [
        "width",
        "height",
        "pixels"
      ],
      "additionalProperties": false,
      "properties": {
        "width": {
          "description": "In pixels.",
          "type": "integer",
          "minimum": 1
        },
        "height": {
          "description": "In pixels.",
          "type": "integer",
          "minimum": 1
        },
        "pixels": {
          "description": "SHA-256 of the decoded picture. Two pictures with the same value look the same, however their files were written.",
          "type": "string",
          "pattern": "^[0-9a-f]{64}$"
        }
      }
    },
    "action": {
      "description": "The one thing the user does on this screen to reach the next one. Never on the last screen, and missing where nobody does anything. One with no place on the screen (a scroll, a wait) has no hotspot.",
      "type": "object",
      "required": [
        "text"
      ],
      "additionalProperties": false,
      "properties": {
        "text": {
          "description": "The action as a person reads it: Tap “Pay now”.",
          "type": "string",
          "minLength": 1
        },
        "type": {
          "description": "What kind of action it is.",
          "enum": [
            "tap",
            "type",
            "scroll",
            "swipe",
            "wait",
            "other"
          ]
        },
        "target": {
          "description": "What it is done to, as the user sees it.",
          "type": "string",
          "minLength": 1
        },
        "value": {
          "description": "What is typed.",
          "type": "string"
        },
        "hotspot": {
          "$ref": "#/$defs/area"
        }
      }
    },
    "problem": {
      "description": "A known issue in the product on this screen.",
      "type": "object",
      "required": [
        "text"
      ],
      "additionalProperties": false,
      "properties": {
        "text": {
          "description": "What is wrong, as a person would describe it.",
          "type": "string",
          "minLength": 1
        },
        "status": {
          "description": "open: it should be fixed. accepted: it is known and stays.",
          "enum": [
            "open",
            "accepted"
          ]
        },
        "url": {
          "description": "The ticket.",
          "type": "string",
          "pattern": "^https?://"
        }
      }
    },
    "mask": {
      "type": "object",
      "required": [
        "area",
        "reason"
      ],
      "additionalProperties": false,
      "properties": {
        "area": {
          "$ref": "#/$defs/area"
        },
        "reason": {
          "description": "Why this part can't be shown or can't be made stable.",
          "type": "string",
          "minLength": 1
        }
      }
    },
    "area": {
      "description": "A rectangle on the picture, in fractions of it from the top left corner, rounded to 4 places. It holds at any size the picture is shown.",
      "type": "object",
      "required": [
        "x",
        "y",
        "width",
        "height"
      ],
      "additionalProperties": false,
      "properties": {
        "x": {
          "description": "Left edge.",
          "type": "number",
          "minimum": 0,
          "maximum": 1
        },
        "y": {
          "description": "Top edge.",
          "type": "number",
          "minimum": 0,
          "maximum": 1
        },
        "width": {
          "description": "Width.",
          "type": "number",
          "minimum": 0,
          "maximum": 1
        },
        "height": {
          "description": "Height.",
          "type": "number",
          "minimum": 0,
          "maximum": 1
        }
      }
    }
  }
};

export const historySchema: Schema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "history.schema.json",
  "title": "History",
  "description": "One flow in one variant, at each version where it changed. The viewer loads it when the flow is opened.",
  "type": "object",
  "required": [
    "schema",
    "id",
    "variant",
    "entries"
  ],
  "additionalProperties": false,
  "properties": {
    "schema": {
      "description": "Version of the format. A reader refuses a version it does not know.",
      "const": 2
    },
    "id": {
      "description": "<feature>/<name>.",
      "type": "string",
      "pattern": "^[a-z0-9_]+/[a-z0-9_]+$"
    },
    "variant": {
      "type": "string",
      "pattern": "^[a-z0-9]+(-[a-z0-9]+)*$"
    },
    "entries": {
      "description": "Oldest first. Between two entries the flow looked like the earlier one.",
      "type": "array",
      "items": {
        "$ref": "#/$defs/entry"
      },
      "minItems": 1
    }
  },
  "$defs": {
    "entry": {
      "type": "object",
      "required": [
        "version"
      ],
      "additionalProperties": false,
      "properties": {
        "version": {
          "description": "Position in the index's versions.",
          "type": "integer",
          "minimum": 0
        },
        "document": {
          "description": "SHA-256 of the flow document. Missing when the flow is removed.",
          "type": "string",
          "pattern": "^[0-9a-f]{64}$"
        },
        "removed": {
          "description": "The flow is gone from this version on.",
          "const": true
        }
      }
    }
  }
};

export const indexSchema: Schema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "index.schema.json",
  "title": "Index",
  "description": "What the viewer loads first: one line of a project, its versions and a summary of every flow. It is computed from builds, can always be made again, and is the only file that is replaced when something is published.",
  "type": "object",
  "required": [
    "schema",
    "project",
    "line",
    "updated",
    "variants",
    "defaultVariant",
    "versions",
    "search",
    "flows"
  ],
  "additionalProperties": false,
  "properties": {
    "schema": {
      "description": "Version of the format. A reader refuses a version it does not know.",
      "const": 2
    },
    "project": {
      "type": "object",
      "required": [
        "id",
        "title"
      ],
      "additionalProperties": false,
      "properties": {
        "id": {
          "type": "string",
          "pattern": "^[a-z0-9]+(-[a-z0-9]+)*$"
        },
        "title": {
          "description": "The name people see.",
          "type": "string",
          "minLength": 1
        },
        "url": {
          "description": "Where the project lives, http or https.",
          "type": "string",
          "pattern": "^https?://"
        }
      }
    },
    "line": {
      "description": "main, or pull-<number>.",
      "type": "string",
      "pattern": "^(main|pull-[1-9][0-9]*)$"
    },
    "updated": {
      "description": "ISO 8601.",
      "type": "string",
      "pattern": "^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}(\\.\\d+)?(Z|[+-]\\d{2}:\\d{2})$"
    },
    "axes": {
      "description": "What variants can differ in, in the order people see it. Needed when there is more than one variant.",
      "type": "array",
      "items": {
        "$ref": "#/$defs/axis"
      }
    },
    "variants": {
      "description": "The variants flows are recorded in, by name.",
      "type": "object",
      "propertyNames": {
        "pattern": "^[a-z0-9]+(-[a-z0-9]+)*$"
      },
      "additionalProperties": {
        "$ref": "#/$defs/variant"
      },
      "minProperties": 1
    },
    "defaultVariant": {
      "description": "The variant a flow without one belongs to. A flow's title, kind, flags and tags are read from it.",
      "type": "string",
      "pattern": "^[a-z0-9]+(-[a-z0-9]+)*$"
    },
    "versions": {
      "description": "The builds of this line, oldest first.",
      "type": "array",
      "items": {
        "$ref": "#/$defs/version"
      },
      "minItems": 1
    },
    "search": {
      "description": "SHA-256 of the search document.",
      "type": "string",
      "pattern": "^[0-9a-f]{64}$"
    },
    "flows": {
      "description": "Every flow the line has or had, ordered by address.",
      "type": "array",
      "items": {
        "$ref": "#/$defs/flow"
      }
    }
  },
  "$defs": {
    "variant": {
      "description": "One combination of options the flows are recorded in, with the settings it was recorded with. They have to be the ones its options set.",
      "type": "object",
      "required": [
        "width",
        "height",
        "density"
      ],
      "additionalProperties": false,
      "properties": {
        "width": {
          "description": "In logical pixels.",
          "type": "integer",
          "minimum": 1,
          "maximum": 10000
        },
        "height": {
          "description": "In logical pixels.",
          "type": "integer",
          "minimum": 1,
          "maximum": 10000
        },
        "density": {
          "description": "Picture pixels per logical pixel.",
          "type": "number",
          "minimum": 0.5,
          "maximum": 4
        },
        "theme": {
          "enum": [
            "light",
            "dark"
          ]
        },
        "locale": {
          "description": "A language tag, such as en or ar-AE.",
          "type": "string",
          "pattern": "^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*$"
        },
        "browser": {
          "description": "For the web: the browser.",
          "type": "string",
          "minLength": 1
        },
        "options": {
          "description": "Its option on each axis: axis → option.",
          "type": "object",
          "propertyNames": {
            "pattern": "^[a-z0-9]+(-[a-z0-9]+)*$"
          },
          "additionalProperties": {
            "type": "string",
            "pattern": "^[a-z0-9]+(-[a-z0-9]+)*$"
          }
        }
      }
    },
    "version": {
      "description": "One build, as the viewer names it.",
      "type": "object",
      "required": [
        "build",
        "commit",
        "label",
        "date",
        "renderer"
      ],
      "additionalProperties": false,
      "properties": {
        "build": {
          "type": "string",
          "pattern": "^[0-9a-f]{64}$"
        },
        "commit": {
          "type": "string",
          "pattern": "^[0-9a-f]{40}([0-9a-f]{24})?$"
        },
        "label": {
          "description": "The short name people use for it: a release, a pull request, a commit.",
          "type": "string",
          "minLength": 1
        },
        "date": {
          "description": "ISO 8601.",
          "type": "string",
          "pattern": "^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}(\\.\\d+)?(Z|[+-]\\d{2}:\\d{2})$"
        },
        "summary": {
          "description": "One line on what it changed.",
          "type": "string",
          "minLength": 1
        },
        "author": {
          "description": "Who made it.",
          "type": "string",
          "minLength": 1
        },
        "url": {
          "description": "http or https.",
          "type": "string",
          "pattern": "^https?://"
        },
        "releases": {
          "description": "The releases that shipped these flows.",
          "type": "array",
          "items": {
            "description": "A tag.",
            "type": "string",
            "minLength": 1
          }
        },
        "live": {
          "description": "True when one of the releases is what customers use.",
          "type": "boolean"
        },
        "draft": {
          "type": "boolean"
        },
        "renderer": {
          "type": "object",
          "required": [
            "family",
            "versions"
          ],
          "additionalProperties": false,
          "properties": {
            "family": {
              "description": "What draws the pictures: <operating system>/<engine>. Only pictures of the same family are compared.",
              "type": "string",
              "pattern": "^[a-z0-9-]+/[a-z0-9-]+$"
            },
            "versions": {
              "description": "The exact versions behind the family. A change here explains a change in many pictures.",
              "type": "object",
              "propertyNames": {
                "minLength": 1
              },
              "additionalProperties": {
                "description": "A version.",
                "type": "string",
                "minLength": 1
              },
              "minProperties": 1
            }
          }
        }
      }
    },
    "flow": {
      "description": "What a list needs to show a flow without opening it.",
      "type": "object",
      "required": [
        "id",
        "title",
        "kind",
        "variants"
      ],
      "additionalProperties": false,
      "properties": {
        "id": {
          "description": "<feature>/<name>.",
          "type": "string",
          "pattern": "^[a-z0-9_]+/[a-z0-9_]+$"
        },
        "title": {
          "description": "The newest title.",
          "type": "string",
          "minLength": 1
        },
        "kind": {
          "description": "happy: the journey reaches its goal under the flags and conditions the flow declares (a flag off, an empty list and a user who backs out are happy paths). unhappy: something fails or is refused on the way.",
          "enum": [
            "happy",
            "unhappy"
          ]
        },
        "flags": {
          "description": "The feature flag values the flow is recorded with. Only flags the flow varies on, so the flows to delete with a flag are easy to find.",
          "type": "object",
          "propertyNames": {
            "minLength": 1
          },
          "additionalProperties": {
            "type": [
              "boolean",
              "string"
            ]
          }
        },
        "conditions": {
          "description": "What the screens are based on, as data: the account, the data behind the screens, what the device answers. For example account: under review.",
          "type": "object",
          "propertyNames": {
            "pattern": "^[a-z0-9_]+$"
          },
          "additionalProperties": {
            "description": "The value, as a person would say it.",
            "type": "string",
            "minLength": 1
          }
        },
        "tags": {
          "description": "Words to filter by, lowercase-kebab.",
          "type": "array",
          "items": {
            "type": "string",
            "pattern": "^[a-z0-9]+(-[a-z0-9]+)*$"
          },
          "uniqueItems": true
        },
        "removed": {
          "description": "True when the newest build no longer has the flow.",
          "type": "boolean"
        },
        "variants": {
          "type": "object",
          "propertyNames": {
            "pattern": "^[a-z0-9]+(-[a-z0-9]+)*$"
          },
          "additionalProperties": {
            "$ref": "#/$defs/summary"
          },
          "minProperties": 1
        }
      }
    },
    "summary": {
      "type": "object",
      "required": [
        "document",
        "history",
        "versions",
        "steps",
        "problems",
        "cover"
      ],
      "additionalProperties": false,
      "properties": {
        "document": {
          "description": "SHA-256 of the newest flow document.",
          "type": "string",
          "pattern": "^[0-9a-f]{64}$"
        },
        "history": {
          "description": "SHA-256 of the flow's history in this variant.",
          "type": "string",
          "pattern": "^[0-9a-f]{64}$"
        },
        "versions": {
          "description": "Positions in versions where the flow changed or was removed, oldest first.",
          "type": "array",
          "items": {
            "type": "integer",
            "minimum": 0
          },
          "minItems": 1,
          "uniqueItems": true
        },
        "steps": {
          "description": "How many screens.",
          "type": "integer",
          "minimum": 1
        },
        "problems": {
          "description": "How many screens have a known issue.",
          "type": "integer",
          "minimum": 0
        },
        "cover": {
          "description": "The first screens.",
          "type": "array",
          "items": {
            "description": "The picture's file in the store.",
            "type": "string",
            "pattern": "^[0-9a-f]{64}\\.(png|webp)$"
          },
          "minItems": 1,
          "maxItems": 6
        }
      }
    },
    "axis": {
      "description": "One way in which variants differ: the screen, the theme, the language, or anything else a project names.",
      "type": "object",
      "required": [
        "id",
        "options"
      ],
      "additionalProperties": false,
      "properties": {
        "id": {
          "type": "string",
          "pattern": "^[a-z0-9]+(-[a-z0-9]+)*$"
        },
        "title": {
          "description": "The name people see. Made from the id when left out.",
          "type": "string",
          "minLength": 1
        },
        "options": {
          "description": "In the order people see them.",
          "type": "array",
          "items": {
            "$ref": "#/$defs/option"
          },
          "minItems": 1
        }
      }
    },
    "option": {
      "description": "One choice on an axis. Every option of an axis sets the same settings, or none: then only the project knows what it means.",
      "type": "object",
      "required": [
        "id"
      ],
      "additionalProperties": false,
      "properties": {
        "id": {
          "type": "string",
          "pattern": "^[a-z0-9]+(-[a-z0-9]+)*$"
        },
        "title": {
          "description": "The name people see. Made from the id when left out.",
          "type": "string",
          "minLength": 1
        },
        "width": {
          "description": "In logical pixels.",
          "type": "integer",
          "minimum": 1,
          "maximum": 10000
        },
        "height": {
          "description": "In logical pixels.",
          "type": "integer",
          "minimum": 1,
          "maximum": 10000
        },
        "density": {
          "description": "Picture pixels per logical pixel.",
          "type": "number",
          "minimum": 0.5,
          "maximum": 4
        },
        "theme": {
          "enum": [
            "light",
            "dark"
          ]
        },
        "locale": {
          "description": "A language tag, such as en or ar-AE.",
          "type": "string",
          "pattern": "^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*$"
        },
        "browser": {
          "description": "For the web: the browser.",
          "type": "string",
          "minLength": 1
        }
      }
    }
  }
};

export const projectsSchema: Schema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "projects.schema.json",
  "title": "Projects",
  "description": "The projects that share a site. The server of the site computes it from their indexes; it isn't in a store.",
  "type": "object",
  "required": [
    "schema",
    "projects"
  ],
  "additionalProperties": false,
  "properties": {
    "schema": {
      "description": "Version of the format. A reader refuses a version it does not know.",
      "const": 2
    },
    "projects": {
      "description": "By title.",
      "type": "array",
      "items": {
        "$ref": "#/$defs/listed"
      }
    },
    "owner": {
      "description": "Whether who asks may change settings. Missing when they may not.",
      "const": true
    },
    "account": {
      "description": "The address of who asks. They can sign out at `/_auth/logout` of the site. Missing when nobody has to sign in.",
      "type": "string",
      "minLength": 1
    }
  },
  "$defs": {
    "listed": {
      "type": "object",
      "required": [
        "id",
        "title",
        "flows",
        "pulls",
        "cover"
      ],
      "additionalProperties": false,
      "properties": {
        "id": {
          "description": "Its folder in the bucket, and its address on the site.",
          "type": "string",
          "pattern": "^[a-z0-9]+(-[a-z0-9]+)*$"
        },
        "title": {
          "description": "What people call it. The id when nothing is on its main line yet.",
          "type": "string",
          "minLength": 1
        },
        "flows": {
          "description": "How many flows its main line has.",
          "type": "integer",
          "minimum": 0
        },
        "pulls": {
          "description": "How many open pull requests someone can look at.",
          "type": "integer",
          "minimum": 0
        },
        "updated": {
          "description": "When its main line last changed, ISO 8601. Missing when nothing is on it yet.",
          "type": "string",
          "pattern": "^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}(\\.\\d+)?(Z|[+-]\\d{2}:\\d{2})$"
        },
        "cover": {
          "description": "Pictures of a few of its flows: a SHA-256 and an extension.",
          "type": "array",
          "items": {
            "type": "string",
            "pattern": "^[0-9a-f]{64}\\.(png|webp)$"
          }
        }
      }
    }
  }
};

export const pullsSchema: Schema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "pulls.schema.json",
  "title": "Pulls",
  "description": "The pull requests someone can look at. It is computed from their refs, and replaced whenever one of them changes.",
  "type": "object",
  "required": [
    "schema",
    "pulls"
  ],
  "additionalProperties": false,
  "properties": {
    "schema": {
      "description": "Version of the format. A reader refuses a version it does not know.",
      "const": 2
    },
    "pulls": {
      "description": "The last one that changed first.",
      "type": "array",
      "items": {
        "$ref": "#/$defs/pull"
      }
    }
  },
  "$defs": {
    "pull": {
      "type": "object",
      "required": [
        "number",
        "title",
        "state",
        "updated",
        "changes"
      ],
      "additionalProperties": false,
      "properties": {
        "number": {
          "description": "Its flows are in the index pull-<number>.",
          "type": "integer",
          "minimum": 1
        },
        "title": {
          "type": "string",
          "minLength": 1
        },
        "state": {
          "description": "open: may still change. merged: its flows are on the main line. closed: it was given up.",
          "enum": [
            "open",
            "merged",
            "closed"
          ]
        },
        "author": {
          "description": "Who made it.",
          "type": "string",
          "minLength": 1
        },
        "url": {
          "description": "Where it is reviewed, http or https.",
          "type": "string",
          "pattern": "^https?://"
        },
        "updated": {
          "description": "ISO 8601.",
          "type": "string",
          "pattern": "^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}(\\.\\d+)?(Z|[+-]\\d{2}:\\d{2})$"
        },
        "changes": {
          "description": "How many flows it changes, against the build it is compared with.",
          "type": "object",
          "required": [
            "changed",
            "new",
            "removed"
          ],
          "additionalProperties": false,
          "properties": {
            "changed": {
              "type": "integer",
              "minimum": 0
            },
            "new": {
              "type": "integer",
              "minimum": 0
            },
            "removed": {
              "type": "integer",
              "minimum": 0
            },
            "unexpected": {
              "description": "How many of them it didn't say it would change. Missing when it doesn't say what it changes.",
              "type": "integer",
              "minimum": 0
            }
          }
        }
      }
    }
  }
};

export const refSchema: Schema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "ref.schema.json",
  "title": "Ref",
  "description": "A name that points at a build. Refs are the only files of a store that change.",
  "type": "object",
  "required": [
    "schema",
    "type",
    "name",
    "commit",
    "updated"
  ],
  "additionalProperties": false,
  "properties": {
    "schema": {
      "description": "Version of the format. A reader refuses a version it does not know.",
      "const": 2
    },
    "type": {
      "description": "main: the main line. pull: a pull request. release: a tag.",
      "enum": [
        "main",
        "pull",
        "release"
      ]
    },
    "name": {
      "description": "The branch, the pull request's number, or the tag.",
      "type": "string",
      "minLength": 1
    },
    "commit": {
      "description": "The commit it is at.",
      "type": "string",
      "pattern": "^[0-9a-f]{40}([0-9a-f]{24})?$"
    },
    "build": {
      "description": "SHA-256 of the build. Missing for a release until a build at or before its commit exists.",
      "type": "string",
      "pattern": "^[0-9a-f]{64}$"
    },
    "baseline": {
      "description": "For a pull request: SHA-256 of the main build it is compared with.",
      "type": "string",
      "pattern": "^[0-9a-f]{64}$"
    },
    "live": {
      "description": "For a release: whether it is what customers use.",
      "type": "boolean"
    },
    "title": {
      "description": "What to show next to the name.",
      "type": "string",
      "minLength": 1
    },
    "url": {
      "description": "http or https.",
      "type": "string",
      "pattern": "^https?://"
    },
    "updated": {
      "description": "ISO 8601.",
      "type": "string",
      "pattern": "^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}(\\.\\d+)?(Z|[+-]\\d{2}:\\d{2})$"
    },
    "state": {
      "description": "For a pull request. open: may still change. merged: its flows are on the main line. closed: it was given up.",
      "enum": [
        "open",
        "merged",
        "closed"
      ]
    },
    "author": {
      "description": "For a pull request: who made it.",
      "type": "string",
      "minLength": 1
    },
    "changes": {
      "description": "For a pull request: how many flows it changes, so a list of them doesn't have to open each.",
      "type": "object",
      "required": [
        "changed",
        "new",
        "removed"
      ],
      "additionalProperties": false,
      "properties": {
        "changed": {
          "type": "integer",
          "minimum": 0
        },
        "new": {
          "type": "integer",
          "minimum": 0
        },
        "removed": {
          "type": "integer",
          "minimum": 0
        },
        "unexpected": {
          "description": "How many of them it didn't say it would change. Missing when it doesn't say what it changes.",
          "type": "integer",
          "minimum": 0
        }
      }
    },
    "scope": {
      "description": "For a pull request: what it says it changes. Missing when it doesn't say.",
      "type": "object",
      "required": [
        "now",
        "first"
      ],
      "additionalProperties": false,
      "properties": {
        "now": {
          "description": "The flows that may change. Empty when none may.",
          "type": "array",
          "items": {
            "$ref": "#/$defs/pattern"
          }
        },
        "first": {
          "description": "What it said the first time.",
          "type": "array",
          "items": {
            "$ref": "#/$defs/pattern"
          }
        },
        "late": {
          "description": "It only said so after a recording had shown what changed.",
          "const": true
        },
        "unread": {
          "description": "Lines of the scope that could not be read.",
          "type": "array",
          "items": {
            "type": "string",
            "minLength": 1
          },
          "minItems": 1
        }
      }
    },
    "files": {
      "description": "For a pull request: the files it changes that draw screens or decide what is recorded.",
      "type": "array",
      "items": {
        "type": "string",
        "minLength": 1
      }
    }
  },
  "$defs": {
    "pattern": {
      "type": "object",
      "required": [
        "pattern"
      ],
      "additionalProperties": false,
      "properties": {
        "pattern": {
          "description": "<feature>/<flow>. A * stands for any text.",
          "type": "string",
          "pattern": "^[a-z0-9_*]+(/[a-z0-9_*]+)?$"
        },
        "reason": {
          "description": "Why these flows change, in the words of whoever changes them.",
          "type": "string",
          "minLength": 1
        }
      }
    }
  }
};

export const reportSchema: Schema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "report.schema.json",
  "title": "Report",
  "description": "What a pull request changes, held against what it said it would. It reports, and decides nothing.",
  "type": "object",
  "required": [
    "schema",
    "commit",
    "verdict",
    "flows",
    "reduced",
    "unchanged",
    "blind"
  ],
  "additionalProperties": false,
  "properties": {
    "schema": {
      "description": "Version of the format. A reader refuses a version it does not know.",
      "const": 2
    },
    "pull": {
      "description": "The number of the pull request. Missing for work that was checked on a computer.",
      "type": "integer",
      "minimum": 1
    },
    "commit": {
      "description": "The commit that was recorded.",
      "type": "string",
      "pattern": "^[0-9a-f]{40}([0-9a-f]{24})?$"
    },
    "verdict": {
      "description": "The worst there is. unexpected: a flow changed that it didn't name. reduced: less is checked than before. undeclared: flows changed, and it doesn't say which may. expected: only what it named changed. unchanged: no flow changed. Unstable flows don't count.",
      "enum": [
        "unexpected",
        "reduced",
        "undeclared",
        "expected",
        "unchanged"
      ]
    },
    "scope": {
      "description": "Missing when the pull request doesn't say what it changes.",
      "type": "object",
      "required": [
        "patterns",
        "widened"
      ],
      "additionalProperties": false,
      "properties": {
        "patterns": {
          "description": "The flows that may change. Empty when none may.",
          "type": "array",
          "items": {
            "$ref": "#/$defs/pattern"
          }
        },
        "widened": {
          "description": "The patterns it added after it first said what it changes.",
          "type": "array",
          "items": {
            "type": "string",
            "minLength": 1
          }
        },
        "late": {
          "description": "It only said so after a recording had shown what changed.",
          "const": true
        },
        "unread": {
          "description": "Lines of the scope that could not be read.",
          "type": "array",
          "items": {
            "type": "string",
            "minLength": 1
          },
          "minItems": 1
        }
      }
    },
    "flows": {
      "description": "Every flow that differs, worst first.",
      "type": "array",
      "items": {
        "$ref": "#/$defs/flow"
      }
    },
    "reduced": {
      "description": "What is checked less than before.",
      "type": "array",
      "items": {
        "$ref": "#/$defs/reduction"
      }
    },
    "unchanged": {
      "description": "The patterns that no difference fits: it said they would change, and no screen shows it.",
      "type": "array",
      "items": {
        "type": "string",
        "minLength": 1
      }
    },
    "blind": {
      "description": "Files that draw screens and were changed, when no flow shows a difference.",
      "type": "array",
      "items": {
        "type": "string",
        "minLength": 1
      }
    }
  },
  "$defs": {
    "pattern": {
      "type": "object",
      "required": [
        "pattern"
      ],
      "additionalProperties": false,
      "properties": {
        "pattern": {
          "description": "<feature>/<flow>. A * stands for any text.",
          "type": "string",
          "pattern": "^[a-z0-9_*]+(/[a-z0-9_*]+)?$"
        },
        "reason": {
          "description": "Why these flows change, in the words of whoever changes them.",
          "type": "string",
          "minLength": 1
        }
      }
    },
    "flow": {
      "type": "object",
      "required": [
        "id",
        "title",
        "status",
        "judgement",
        "variants",
        "steps"
      ],
      "additionalProperties": false,
      "properties": {
        "id": {
          "type": "string",
          "pattern": "^[a-z0-9_]+/[a-z0-9_]+$"
        },
        "title": {
          "type": "string",
          "minLength": 1
        },
        "status": {
          "enum": [
            "changed",
            "new",
            "removed"
          ]
        },
        "judgement": {
          "description": "unexpected: the pull request says what it changes, and not this. undeclared: it doesn't say what it changes. new: it wasn't there before, so nothing was broken. unstable: it also differs when nothing changed, so this says nothing.",
          "enum": [
            "unexpected",
            "undeclared",
            "expected",
            "new",
            "unstable"
          ]
        },
        "reason": {
          "description": "What the pull request says about it.",
          "type": "string",
          "minLength": 1
        },
        "variants": {
          "description": "The variants it differs in.",
          "type": "array",
          "items": {
            "type": "string",
            "minLength": 1
          },
          "minItems": 1
        },
        "steps": {
          "description": "How many screens differ, in the variant with the most.",
          "type": "object",
          "required": [
            "screen",
            "action",
            "added",
            "removed"
          ],
          "additionalProperties": false,
          "properties": {
            "screen": {
              "description": "The picture changed.",
              "type": "integer",
              "minimum": 0
            },
            "action": {
              "description": "Only the action changed.",
              "type": "integer",
              "minimum": 0
            },
            "added": {
              "description": "New screens.",
              "type": "integer",
              "minimum": 0
            },
            "removed": {
              "description": "Screens that are gone.",
              "type": "integer",
              "minimum": 0
            }
          }
        },
        "sameAs": {
          "description": "A flow of the same judgement that shows every change of this one, so looking at that one is enough: a screen that is part of many journeys changes in all of them.",
          "type": "string",
          "pattern": "^[a-z0-9_]+/[a-z0-9_]+$"
        }
      }
    },
    "reduction": {
      "type": "object",
      "required": [
        "what"
      ],
      "additionalProperties": false,
      "properties": {
        "what": {
          "description": "flow_removed, variant_removed, step_removed: it isn't recorded anymore. not_run: it is missing from a recording that isn't complete. Without a flow: some flow failed that was never recorded before. mask_added: a part of a screen is covered now. problem_removed: a known issue was taken back, and the screen looks the same. renderer_changed: another renderer drew the pictures, so they could not be compared. file_edited: a file that decides what is recorded.",
          "enum": [
            "flow_removed",
            "variant_removed",
            "step_removed",
            "not_run",
            "mask_added",
            "problem_removed",
            "renderer_changed",
            "file_edited"
          ]
        },
        "flow": {
          "type": "string",
          "pattern": "^[a-z0-9_]+/[a-z0-9_]+$"
        },
        "title": {
          "description": "The title of the flow.",
          "type": "string",
          "minLength": 1
        },
        "step": {
          "description": "The name of the step.",
          "type": "string",
          "minLength": 1
        },
        "variants": {
          "type": "array",
          "items": {
            "type": "string",
            "minLength": 1
          },
          "minItems": 1
        },
        "file": {
          "type": "string",
          "minLength": 1
        },
        "detail": {
          "description": "Why something is covered, or what was taken back.",
          "type": "string",
          "minLength": 1
        }
      }
    }
  }
};

export const searchSchema: Schema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "search.schema.json",
  "title": "Search",
  "description": "The words of every flow as it is now, in its default variant. The viewer loads it when someone searches.",
  "type": "object",
  "required": [
    "schema",
    "flows"
  ],
  "additionalProperties": false,
  "properties": {
    "schema": {
      "description": "Version of the format. A reader refuses a version it does not know.",
      "const": 2
    },
    "flows": {
      "description": "By address.",
      "type": "object",
      "propertyNames": {
        "type": "string",
        "pattern": "^[a-z0-9_]+/[a-z0-9_]+$"
      },
      "additionalProperties": {
        "$ref": "#/$defs/words"
      }
    }
  },
  "$defs": {
    "words": {
      "type": "object",
      "required": [
        "steps"
      ],
      "additionalProperties": false,
      "properties": {
        "entry": {
          "description": "How a person reaches the first screen.",
          "type": "string",
          "minLength": 1
        },
        "outcome": {
          "description": "How the journey ends.",
          "type": "string",
          "minLength": 1
        },
        "steps": {
          "type": "array",
          "minItems": 1,
          "items": {
            "$ref": "#/$defs/step"
          }
        }
      }
    },
    "step": {
      "type": "object",
      "required": [
        "name"
      ],
      "additionalProperties": false,
      "properties": {
        "name": {
          "description": "The step's name.",
          "type": "string",
          "pattern": "^[a-z0-9_]+$"
        },
        "action": {
          "description": "What the user does there.",
          "type": "string",
          "minLength": 1
        },
        "note": {
          "description": "What to notice.",
          "type": "string",
          "minLength": 1
        },
        "problem": {
          "description": "The known issue.",
          "type": "string",
          "minLength": 1
        }
      }
    }
  }
};

export const unstableSchema: Schema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "unstable.schema.json",
  "title": "Unstable",
  "description": "The flows that differ from one recording to the next with the same code. Reports list them apart.",
  "type": "object",
  "required": [
    "schema",
    "commit",
    "updated",
    "times",
    "flows"
  ],
  "additionalProperties": false,
  "properties": {
    "schema": {
      "description": "Version of the format. A reader refuses a version it does not know.",
      "const": 2
    },
    "commit": {
      "description": "The commit that was recorded.",
      "type": "string",
      "pattern": "^[0-9a-f]{40}([0-9a-f]{24})?$"
    },
    "updated": {
      "description": "ISO 8601.",
      "type": "string",
      "pattern": "^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}(\\.\\d+)?(Z|[+-]\\d{2}:\\d{2})$"
    },
    "times": {
      "description": "How often it was recorded.",
      "type": "integer",
      "minimum": 2
    },
    "flows": {
      "description": "<feature>/<name> of each.",
      "type": "array",
      "items": {
        "type": "string",
        "pattern": "^[a-z0-9_]+/[a-z0-9_]+$"
      }
    }
  }
};
