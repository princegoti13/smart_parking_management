import { test, expect } from "@playwright/test";

const BASE_URL = process.env.E2E_BASE_URL || "http://localhost:5173";

test.describe("ParkSmart AI End-to-End Journeys", () => {
  test("Public landing page displays live locations", async ({ page }) => {
    await page.goto(BASE_URL);
    await expect(page.getByText("ParkSmart AI")).toBeVisible();
    await expect(page.getByText("Real-Time Facility Overview")).toBeVisible();
  });

  test("Admin login loads dashboard charts", async ({ page }) => {
    await page.goto(`${BASE_URL}/login`);
    await page.getByRole("button", { name: "Admin" }).click();
    await page.getByRole("button", { name: "Sign In" }).click();
    await expect(page).toHaveURL(/\/admin/);
    await expect(page.getByText("Administrative Command Center")).toBeVisible();
  });

  test("Security Guard login loads Gate Console", async ({ page }) => {
    await page.goto(`${BASE_URL}/login`);
    await page.getByRole("button", { name: "Guard" }).click();
    await page.getByRole("button", { name: "Sign In" }).click();
    await expect(page).toHaveURL(/\/guard/);
    await expect(page.getByText(/Gate Console/)).toBeVisible();
  });

  test("User login loads User Dashboard", async ({ page }) => {
    await page.goto(`${BASE_URL}/login`);
    await page.getByRole("button", { name: "User" }).click();
    await page.getByRole("button", { name: "Sign In" }).click();
    await expect(page).toHaveURL(/\/user/);
    await expect(page.getByText("My Parking Dashboard")).toBeVisible();
  });
});
