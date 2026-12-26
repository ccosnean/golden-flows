import { ask, onSend } from "./ask.ts";

onSend("add", async (values) => {
  const { id } = await ask<{ id: string }>("POST", "/_projects", { title: values.get("title") });
  location.assign(`/${id}/settings`);
});
