// step115b: per-screen steps run in the page before the screenshot (open a menu, a dialog, ...). Dev only.
// ACTIONS[name](page): runs before a full-page screenshot.
// REGIONS[name]: list of { label, design(page) -> locator, app(page) -> locator (opens the overlay first) } for overlay screens.
export const ACTIONS = {}
ACTIONS['lead-form'] = async (page) => { await page.waitForTimeout(1500) }   // members + modules load after the first paint

const panel = (n) => (page) => page.locator('div[style*="box-shadow"]').nth(n)

// Detail designs are drawn WITHOUT the app shell on a 1280 canvas: compare that canvas with the app's <main> at a 1504 viewport (1504 - 224 sidebar = 1280).
const detail = (label) => [{
  label,
  width: 1504,
  extraH: 56,
  design: (page) => page.locator('body > div').first(),
  app: async (page) => { await page.waitForTimeout(600); return page.locator('#main-content') },
}]

export const REGIONS = {
  'lead-detail': detail('page'),
  'client-detail': detail('page'),
  'task-detail': detail('page'),
  'meeting-detail': detail('page'),
  'task-form': [{
    label: 'dialog',
    design: panel(0),
    app: async (page) => {
      await page.getByRole('button', { name: 'Add task' }).first().click()
      const dlg = page.getByRole('dialog')
      await dlg.waitFor()
      await page.waitForTimeout(500)
      return dlg
    },
  }],
  'meeting-form': [{
    label: 'dialog',
    design: panel(0),
    app: async (page) => {
      await page.getByRole('button', { name: 'Add meeting' }).first().click()
      const dlg = page.getByRole('dialog')
      await dlg.waitFor()
      await page.waitForTimeout(500)
      return dlg
    },
  }],
  'menus-search-bell-company': [
    {
      label: 'search',
      design: panel(0),
      app: async (page) => {
        await page.keyboard.press('Control+k')
        await page.getByRole('dialog', { name: 'Search' }).waitFor()
        await page.keyboard.type('ca')
        await page.waitForTimeout(900)
        return page.getByRole('dialog', { name: 'Search' })
      },
    },
    {
      label: 'bell menu',
      design: panel(1),
      app: async (page) => {
        await page.getByRole('button', { name: 'Notifications' }).click()
        await page.waitForTimeout(300)
        return page.getByRole('menu').first()
      },
    },
    {
      label: 'company and user menu',
      design: panel(2),
      app: async (page) => {
        await page.getByRole('button', { name: 'Account menu' }).first().click()
        await page.waitForTimeout(300)
        return page.getByRole('menu').first()
      },
    },
  ],
}

// ── Batch 4 (prospect-dialogs, import-dialog) ───────────────────────────────────
const LEADS_CSV = `Name,Company,Email,Phone,Priority
Farhana Karim,Northwind Textiles Ltd,farhana@northwind.example,+8801700000001,High
Duplicate Person,Skyro,dup@skyro.example,+8801700000002,Medium
Imran Sheikh,Aster Foods,imran@aster.example,+8801700000003,Low
,No Name Row,none@example.com,+8801700000004,High
Tania Akter,Blue Ridge Ltd,tania@blueridge.example,+8801700000005,Medium
`
Object.assign(REGIONS, {
  'prospect-dialogs': [
    {
      label: 'add prospect',
      design: panel(0),
      app: async (page) => {
        await page.getByRole('button', { name: 'Add prospect' }).first().click()
        await page.getByRole('dialog').waitFor(); await page.waitForTimeout(300)
        return page.getByRole('dialog')
      },
    },
    {
      label: 'manage categories',
      design: panel(1),
      app: async (page) => {
        await page.getByRole('button', { name: 'Manage categories' }).first().click()
        await page.getByRole('dialog').waitFor(); await page.waitForTimeout(500)
        return page.getByRole('dialog')
      },
    },
  ],
  'import-dialog': [
    {
      label: 'choose file',
      design: (page) => page.locator('div[style*="box-shadow"]').first(),
      app: async (page) => {
        await page.getByRole('button', { name: /^Import$/ }).first().click()
        await page.getByRole('dialog').waitFor(); await page.waitForTimeout(300)
        return page.getByRole('dialog')
      },
    },
    {
      label: 'check result',
      design: (page) => page.locator('div[style*="width:680px"]').nth(1),
      app: async (page) => {
        await page.getByRole('button', { name: /^Import$/ }).first().click()
        await page.getByRole('dialog').waitFor()
        await page.setInputFiles('#csv-file-input', { name: 'leads.csv', mimeType: 'text/csv', buffer: Buffer.from(LEADS_CSV) })
        await page.getByRole('button', { name: 'Check file' }).click()
        await page.getByText('Check result').waitFor(); await page.waitForTimeout(400)
        return page.locator('[role=dialog] div.rounded-3xl', { hasText: 'Check result' }).first()
      },
    },
  ],
})

// ── Batch 4 / client family ────────────────────────────────────────────────────────────────────────────
// Field helper: the control that follows a <label> (FormKit labels are not bound with htmlFor).
const esc = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
export const fieldOf = (page, label, n = 0, tag = 'input') => page.locator('label', { hasText: new RegExp('^' + esc(label) + '\\*?( \\(required\\))?$') }).nth(n).locator('xpath=following-sibling::*[1]').locator(`xpath=(self::${tag} | .//${tag})[1]`)
// Fills the New client form with the design's sample (flat tier 300 / 30,000, one-time 200,000, 3-month advance billing, 24 months, VAT 5%).
export async function fillClientForm(page) {
  await fieldOf(page, 'Company name').fill('Northwind Textiles Ltd')
  await fieldOf(page, 'Assigned manager', 0, 'select').selectOption({ label: 'Nabil (CRM user)' })
  await fieldOf(page, 'Headcount').fill('250')
  for (const m of ['Payroll', 'Attendance', 'Leave']) { const b = page.getByRole('button', { name: m, exact: true }); if (await b.count()) await b.click() }   // tolerant: the module fixture varies per batch
  await fieldOf(page, 'Signing date').fill('3 Dec 2026'); await page.keyboard.press('Tab')
  await fieldOf(page, 'Contract start').fill('9 Dec 2026'); await page.keyboard.press('Tab')
  await fieldOf(page, 'Term', 0, 'select').selectOption('24')
  await page.getByLabel('Tier 1 up to').fill('300'); await page.getByLabel('Tier 1 price').fill('30000')
  await fieldOf(page, 'One-time implementation (BDT)').fill('200000')
  await fieldOf(page, 'Billing frequency', 0, 'select').selectOption('3')
  await fieldOf(page, 'Billing timing', 0, 'select').selectOption('advance')
  await fieldOf(page, 'Payment due (days)').fill('15')
  await fieldOf(page, 'Increase after the lock (%)').fill('10')
  await page.getByRole('switch', { name: 'Increase to be agreed' }).click()
  await fieldOf(page, 'ITES VAT exemption', 0, 'select').selectOption('false')
  await page.waitForTimeout(300)
}
ACTIONS['client-form'] = fillClientForm

REGIONS['convert-dialog'] = [{
  label: 'dialog',
  design: panel(0),
  app: async (page) => {
    await page.getByRole('button', { name: 'Convert to client' }).first().click()
    await page.getByRole('dialog').waitFor()
    await page.waitForTimeout(400)
    return page.getByRole('dialog')
  },
}]
REGIONS['terms-dialog'] = [{
  label: 'dialog',
  design: panel(0),
  app: async (page) => {
    await page.getByRole('button', { name: /^(Edit|Add) terms$/ }).first().click()
    await page.getByRole('dialog').waitFor()
    await page.waitForTimeout(500)
    return page.getByRole('dialog')
  },
}]

// ── Batch 5 (members): the add-member dialog opens from the Members page ───────────────────────────
REGIONS['add-member-dialog'] = [{
  label: 'dialog',
  design: panel(0),
  app: async (page) => {
    await page.getByRole('button', { name: 'Add member' }).first().click()
    await page.getByRole('dialog').waitFor()
    await page.waitForTimeout(400)
    return page.getByRole('dialog')
  },
}]
ACTIONS.members = async (page) => { await page.waitForTimeout(800) }
ACTIONS['members-invitations'] = async (page) => { await page.waitForTimeout(800) }
ACTIONS.modules = async (page) => { await page.waitForTimeout(800) }

// ── step117a: lead-offer.html (the section on the lead page + the Revise offer dialog) and client-headcount.html (three cards) ──
const designCards = (page) => page.locator('div[style*="border-radius:12px"][style*="padding:22px"]')
const clientTermsCard = (path) => async (page) => {
  await page.goto(new URL(path, page.url()).href, { waitUntil: 'networkidle' })
  await page.waitForTimeout(900)
  return page.locator('[data-testid="headcount-card"]')
}
Object.assign(REGIONS, {
  'lead-offer': [
    {
      label: 'section',
      design: (page) => designCards(page).first(),
      app: async (page) => { await page.waitForTimeout(900); return page.locator('[data-testid="offer-section"]') },
    },
    {
      label: 'revise dialog',
      design: panel(0),
      app: async (page) => {
        await page.getByRole('button', { name: 'Revise offer' }).first().click()
        const dlg = page.getByRole('dialog'); await dlg.waitFor(); await page.waitForTimeout(400)
        return dlg
      },
    },
  ],
  'client-headcount': [
    { label: 'per employee', design: (page) => designCards(page).nth(0), app: clientTermsCard('/clients/client-10?tab=terms') },
    { label: 'flat', design: (page) => designCards(page).nth(1), app: clientTermsCard('/clients/client-11?tab=terms') },
    { label: 'flat, above', design: (page) => designCards(page).nth(2), app: clientTermsCard('/clients/client-12?tab=terms') },
  ],
})
