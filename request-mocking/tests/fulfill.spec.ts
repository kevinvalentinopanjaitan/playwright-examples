import { expect, test } from "@playwright/test"

/**
 * route.fulfill() returns a completely synthetic response — Playwright never
 * contacts the real server. Use it to control exactly what the page receives.
 *
 * Note: fetch() calls in page.setContent() pages require absolute URLs since
 * there is no HTTP origin to resolve relative paths against.
 */

test("mock a JSON API response", async ({ page }) => {
  await page.route("**/api/user", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ name: "Ada Lovelace", role: "admin" }),
    })
  })

  await page.setContent(`
    <button id="load">Load user</button>
    <p id="name"></p>
    <p id="role"></p>
    <script>
      document.getElementById('load').onclick = async () => {
        const res = await fetch('http://mock.test/api/user')
        const data = await res.json()
        document.getElementById('name').textContent = data.name
        document.getElementById('role').textContent = data.role
      }
    </script>
  `)

  await page.getByRole("button", { name: "Load user" }).click()

  await expect(page.locator("#name")).toHaveText("Ada Lovelace")
  await expect(page.locator("#role")).toHaveText("admin")
})

test("simulate a server error to test error handling UI", async ({ page }) => {
  await page.route("**/api/products", async (route) => {
    await route.fulfill({
      status: 500,
      contentType: "application/json",
      body: JSON.stringify({ error: "Internal Server Error" }),
    })
  })

  await page.setContent(`
    <button id="load">Load products</button>
    <ul id="list"></ul>
    <p id="error" hidden>Something went wrong. Please try again.</p>
    <script>
      document.getElementById('load').onclick = async () => {
        const res = await fetch('http://mock.test/api/products')
        if (!res.ok) {
          document.getElementById('error').hidden = false
          return
        }
        const products = await res.json()
        const list = document.getElementById('list')
        products.forEach(p => {
          const li = document.createElement('li')
          li.textContent = p.name
          list.appendChild(li)
        })
      }
    </script>
  `)

  await page.getByRole("button", { name: "Load products" }).click()

  await expect(page.locator("#error")).toBeVisible()
  await expect(page.locator("#list li")).toHaveCount(0)
})

test("use a glob pattern to mock multiple API endpoints at once", async ({ page }) => {
  await page.route("**/api/**", async (route) => {
    const url = route.request().url()

    if (url.includes("/api/user")) {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ name: "Grace Hopper" }),
      })
    } else if (url.includes("/api/settings")) {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ theme: "dark" }),
      })
    } else {
      await route.fulfill({ status: 404 })
    }
  })

  await page.setContent(`
    <button id="load">Load dashboard</button>
    <p id="username"></p>
    <p id="theme"></p>
    <script>
      document.getElementById('load').onclick = async () => {
        const [user, settings] = await Promise.all([
          fetch('http://mock.test/api/user').then(r => r.json()),
          fetch('http://mock.test/api/settings').then(r => r.json()),
        ])
        document.getElementById('username').textContent = user.name
        document.getElementById('theme').textContent = settings.theme
      }
    </script>
  `)

  await page.getByRole("button", { name: "Load dashboard" }).click()

  await expect(page.locator("#username")).toHaveText("Grace Hopper")
  await expect(page.locator("#theme")).toHaveText("dark")
})
