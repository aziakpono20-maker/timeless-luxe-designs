import {test,expect} from "@playwright/test";
test("homepage presents brand and primary action",async({page})=>{await page.goto("http://localhost:3000");await expect(page.getByRole("heading",{name:/Spaces that feel timeless/i})).toBeVisible();await expect(page.getByRole("link",{name:/Begin a project/i})).toBeVisible()});
