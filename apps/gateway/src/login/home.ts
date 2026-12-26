import { addressOf } from "../wire.ts";
import { ask, button, field, h, openDialog } from "./ask.ts";

document.getElementById("new")?.addEventListener("click", () => {
  const shown = h("strong");
  const name = field("Name", { name: "title", maxlength: "60", placeholder: "Corner Shop" });
  const address = field(
    "Address",
    { name: "address", maxlength: "60", autocapitalize: "off", placeholder: "corner-shop" },
    h("span", {}, shown, " It can't be changed later."),
  );
  let isChosen = false;
  const show = (): void => {
    if (!isChosen) address.input.value = addressOf(name.input.value);
    shown.textContent = `${location.host}/${address.input.value || "…"}`;
  };
  name.input.addEventListener("input", show);
  address.input.addEventListener("input", () => {
    isChosen = address.input.value !== "";
    show();
  });
  show();
  openDialog({
    title: "New project",
    body: [
      h("p", {}, "One for each app. Next you see how to publish to it."),
      name.row,
      address.row,
    ],
    send: button("Create project", "main", "submit"),
    act: async () => {
      const { id } = await ask<{ id: string }>("POST", "/_projects", {
        title: name.input.value,
        address: address.input.value.trim(),
      });
      location.assign(`/${id}/settings`);
    },
  });
});
