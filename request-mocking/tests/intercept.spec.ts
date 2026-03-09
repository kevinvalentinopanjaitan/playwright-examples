import { expect, test } from "@playwright/test"

/**
 * page.waitForRequest() and page.waitForResponse() let you capture and assert
 * on requests as they happen. A route handler also gives you access to the
 * full request object — url, method, headers, and body — before fulfilling.
 */

test("inspect request details inside a route handler", async ({ page }) => {
  let capturedMethod = ""
  let capturedHeader = ""

  await page.route("**/api/profile", async (route) => {
    capturedMethod = route.request().method()
    capturedHeader = route.request().headers()["x-api-version"] ?? ""

    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ name: "Margaret Hamilton" }),
    })
  })

  await page.setContent(`
    <button id="load">Load profile</button>
    <p id="name"></p>
    <script>
      document.getElementById('load').onclick = async () => {
        const res = await fetch('http://mock.test/api/profile', {
          headers: { 'X-Api-Version': '2' }
        })
        const data = await res.json()
        document.getElementById('name').textContent = data.name
      }
    </script>
  `)

  await page.getByRole("button", { name: "Load profile" }).click()

  await expect(page.locator("#name")).toHaveText("Margaret Hamilton")
  expect(capturedMethod).toBe("GET")
  expect(capturedHeader).toBe("2")
})

test("use waitForRequest to assert what the page sends to the server", async ({ page }) => {
  await page.route("**/api/search**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ results: ["Playwright", "Puppeteer", "Cypress"] }),
    })
  })

  await page.setContent(`
    <input id="query" placeholder="Search..." />
    <button id="search">Search</button>
    <ul id="results"></ul>
    <script>
      document.getElementById('search').onclick = async () => {
        const query = document.getElementById('query').value
        const res = await fetch('http://mock.test/api/search?q=' + encodeURIComponent(query))
        const data = await res.json()
        const list = document.getElementById('results')
        list.innerHTML = ''
        data.results.forEach(r => {
          const li = document.createElement('li')
          li.textContent = r
          list.appendChild(li)
        })
      }
    </script>
  `)

  await page.locator("#query").fill("testing frameworks")

  // Set up the listener BEFORE the click that triggers the request
  const requestPromise = page.waitForRequest((req) =>
    req.url().includes("/api/search")
  )

  await page.getByRole("button", { name: "Search" }).click()

  const request = await requestPromise
  expect(request.url()).toContain("q=testing%20frameworks")
  expect(request.method()).toBe("GET")

  await expect(page.locator("#results li")).toHaveCount(3)
  await expect(page.locator("#results li").first()).toHaveText("Playwright")
})

test("use waitForResponse to assert what the server sends back", async ({ page }) => {
  await page.route("**/api/submit", async (route) => {
    const requestBody = JSON.parse(route.request().postData() ?? "{}")

    await route.fulfill({
      status: 201,
      contentType: "application/json",
      body: JSON.stringify({
        id: "order-999",
        item: requestBody.item,
        status: "confirmed",
      }),
    })
  })

  await page.setContent(`
    <button id="order">Place order</button>
    <p id="status"></p>
    <script>
      document.getElementById('order').onclick = async () => {
        const res = await fetch('http://mock.test/api/submit', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ item: 'Playwright book', quantity: 1 })
        })
        const data = await res.json()
        document.getElementById('status').textContent = data.status
      }
    </script>
  `)

  // Set up the listener BEFORE the click that triggers the request
  const responsePromise = page.waitForResponse(
    (res) => res.url().includes("/api/submit") && res.status() === 201
  )

  await page.getByRole("button", { name: "Place order" }).click()

  const response = await responsePromise
  const body = await response.json()

  expect(response.status()).toBe(201)
  expect(body.id).toBe("order-999")
  expect(body.item).toBe("Playwright book")
  expect(body.status).toBe("confirmed")

  await expect(page.locator("#status")).toHaveText("confirmed")
})
