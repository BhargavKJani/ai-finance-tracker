import { expect, test } from "@playwright/test";

test("subscription finder and Ask Moneytwin work on sample data", async ({ page }) => {
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Load sample data" }).last().click();
  await expect(page.getByTestId("toast")).toContainText(/Imported 250 transactions/);

  const subs = page.getByTestId("subscriptions");
  await expect(subs).toContainText("Netflix");
  await expect(subs).toContainText("Spotify");
  await expect(subs.getByTestId("subs-yearly")).toContainText("₹");
  await subs.getByRole("button", { name: "All recurring" }).click();
  await expect(subs).toContainText("EMI");

  const ask = page.getByTestId("ask-moneytwin");
  await ask.getByTestId("ask-input").fill("How much did I spend on Swiggy in October?");
  await ask.getByRole("button", { name: "Send" }).click();
  await expect(ask.getByTestId("ask-answer")).toContainText(/Swiggy.*October 2026/);
});
