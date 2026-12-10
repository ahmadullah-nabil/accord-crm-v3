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
// step117 A2: the app's Select is a custom combobox, not a <select>: click the trigger, then the option by its visible label.
export async function pickOption(page, label, optionText, n = 0) {
  await fieldOf(page, label, n, 'button').click()
  await page.getByRole('option', { name: optionText, exact: true }).click()
}
// Fills the New client form with the design's sample (flat tier 300 / 30,000, one-time 200,000, 3-month advance billing, 24 months, VAT 5%).
export async function fillClientForm(page) {
  await fieldOf(page, 'Company name').fill('Northwind Textiles Ltd')
  await pickOption(page, 'Assigned manager', 'Nabil (CRM user)')
  await fieldOf(page, 'Headcount').fill('250')
  for (const m of ['Payroll', 'Attendance', 'Leave']) { const b = page.getByRole('button', { name: m, exact: true }); if (await b.count()) await b.click() }   // tolerant: the module fixture varies per batch
  await fieldOf(page, 'Signing date').fill('3 Dec 2026'); await page.keyboard.press('Tab')
  await fieldOf(page, 'Contract start').fill('9 Dec 2026'); await page.keyboard.press('Tab')
  await pickOption(page, 'Term', '24 months')
  await page.getByLabel('Tier 1 up to').fill('300'); await page.getByLabel('Tier 1 price').fill('30000')
  await fieldOf(page, 'One-time implementation (BDT)').fill('200000')
  await pickOption(page, 'Billing frequency', 'Every 3 months')
  await pickOption(page, 'Billing timing', 'In advance')
  await fieldOf(page, 'Payment due (days)').fill('15')
  await fieldOf(page, 'Increase after the lock (%)').fill('10')
  await page.getByRole('switch', { name: 'Increase to be agreed' }).click()
  await pickOption(page, 'ITES VAT exemption', 'No')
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
const offerCards = (page) => page.locator('div[style*="width:340px"][style*="padding:20px"]')
const offerCardAt = (path) => async (page) => {
  await page.goto(new URL(path, page.url()).href, { waitUntil: 'networkidle' })
  await page.waitForTimeout(900)
  return page.locator('[data-testid="offer-section"]')
}
const clientTermsCard = (path) => async (page) => {
  await page.goto(new URL(path, page.url()).href, { waitUntil: 'networkidle' })
  await page.waitForTimeout(900)
  return page.locator('[data-testid="headcount-card"]')
}
Object.assign(REGIONS, {
  'lead-offer': [
    { label: 'flat price', design: (page) => offerCards(page).nth(0), app: offerCardAt('/leads/lead-100') },
    { label: 'per employee', design: (page) => offerCards(page).nth(1), app: offerCardAt('/leads/lead-3') },
    { label: 'empty', design: (page) => offerCards(page).nth(2), app: offerCardAt('/leads/lead-2') },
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

// ── follow-up to step116d/117a2: meeting-outcome.html, add-activity-offer.html, select-menus.html (boards of several boxes) ──
const boxAt = (w, n) => (page) => page.locator(`div[style*="width:${w}px"][style*="box-sizing:border-box"][style*="border-radius"]`).nth(n)
Object.assign(REGIONS, {
  'meeting-outcome': [
    {
      label: 'banner',
      design: (page) => page.locator('div[style*="width:640px"][style*="background:#FFF8E8"]').first(),
      app: async (page) => { await page.goto(new URL('/meetings/meeting-20', page.url()).href, { waitUntil: 'networkidle' }); await page.waitForTimeout(700); return page.locator('[data-testid="outcome-banner"]') },
    },
    {
      label: 'dialog',
      design: (page) => page.locator('div[style*="width:560px"][style*="box-shadow"]').first(),
      app: async (page) => {
        await page.goto(new URL('/meetings/meeting-20', page.url()).href, { waitUntil: 'networkidle' }); await page.waitForTimeout(700)
        await page.getByRole('button', { name: 'Record what happened' }).first().click()
        const dlg = page.getByRole('dialog'); await dlg.waitFor(); await page.waitForTimeout(400)
        return dlg
      },
    },
  ],
})

const openAddEmail = async (page) => {
  await page.goto(new URL('/leads/lead-100', page.url()).href, { waitUntil: 'networkidle' }); await page.waitForTimeout(900)
  await page.getByRole('button', { name: 'Add note' }).first().click()
  const dlg = page.getByRole('dialog'); await dlg.waitFor()
  await dlg.getByRole('button', { name: 'Email', exact: true }).click()
  await dlg.getByLabel('Offer in this email').check()
  return dlg
}
Object.assign(REGIONS, {
  'add-activity-offer': [
    { label: 'offer block, existing version', design: (page) => page.locator('div[style*="background:#FAFBFC"]').nth(0),
      app: async (page) => { const d = await openAddEmail(page); await page.waitForTimeout(300); return d.locator('[data-testid="email-offer"]') } },
    { label: 'offer block, new version', design: (page) => page.locator('div[style*="background:#FAFBFC"]').nth(1),
      app: async (page) => { const d = await openAddEmail(page); await d.getByRole('radio', { name: 'Record a new version' }).click(); await page.waitForTimeout(300); return d.locator('[data-testid="email-offer"]') } },
  ],
})

// ── step117b: clients-ending-soon.html (the Contracts ending soon view) and offboard-dialog.html (offboard + reactivate dialogs) ──
ACTIONS['clients-ending-soon'] = async (page) => {
  await page.getByRole('button', { name: /Contracts ending soon/ }).click()
  await page.waitForTimeout(500)
}
REGIONS['offboard-dialog'] = [{
  label: 'offboard dialog',
  design: panel(0),
  app: async (page) => {
    await page.waitForTimeout(600)
    await page.getByRole('tab', { name: 'Overview' }).click()
    await page.getByRole('button', { name: 'Offboard client' }).first().click()
    await page.getByRole('dialog').waitFor()
    await page.waitForTimeout(400)
    return page.getByRole('dialog')
  },
}, {
  label: 'reactivate dialog',
  design: panel(1),
  app: async (page) => {
    await page.goto('http://localhost:5199/clients/client-31', { waitUntil: 'networkidle' })
    await page.getByRole('button', { name: 'Reactivate' }).first().click()
    await page.getByRole('dialog').waitFor()
    await page.waitForTimeout(400)
    return page.getByRole('dialog')
  },
}]

// ── step117c: column-picker.html (the shared Columns control). The design draws one popover per list; compared here: the Leads popover on the Leads list, and the phone sheet on a 390 screen. ──
const openColumns = async (page) => {
  await page.waitForTimeout(800)
  await page.getByRole('button', { name: /^Columns/ }).click()
  await page.getByRole('dialog', { name: 'Columns' }).waitFor()
  await page.waitForTimeout(300)
  return page.getByRole('dialog', { name: 'Columns' })
}
REGIONS['column-picker'] = [{
  label: 'leads popover',
  design: panel(0),
  app: openColumns,
}, {
  label: 'phone sheet',
  width: 390,
  design: (page) => page.locator('div[style*="-10px 30px"]'),
  app: openColumns,
}]

// ── step118: add-activity.html (the Add activity dialog: Call + follow-up, Note, Email, Meeting) ──
const openActivity = async (page, kind) => {
  await page.waitForTimeout(900)
  await page.getByRole('button', { name: kind === 'Note' ? 'Add note' : 'Log follow-up' }).first().click()
  const dlg = page.getByRole('dialog', { name: undefined }).last()
  await dlg.waitFor()
  if (kind === 'Email' || kind === 'Meeting') await dlg.getByRole('button', { name: kind, exact: true }).click()
  return dlg
}
REGIONS['add-activity'] = [{
  label: 'call with follow-up', design: panel(0),
  app: async (page) => {
    const d = await openActivity(page, 'Call')
    await d.locator('#aa-desc').fill('Spoke to the HR head. Asked for a revised quote including the salary sheet.')
    await d.getByRole('switch').last().check({ force: true })
    await d.getByRole('button', { name: 'Next week' }).click()
    await page.waitForTimeout(300)
    return d
  },
}, {
  label: 'note', design: panel(1),
  app: async (page) => {
    const d = await openActivity(page, 'Note')
    await d.locator('#aa-desc').fill('Company incorporation is still in progress. Decision expected in January.')
    return d
  },
}, {
  label: 'email', design: panel(2),
  app: async (page) => {
    const d = await openActivity(page, 'Email')
    await d.locator('#aa-subject').fill('Financial proposal for Carnival Internet')
    await d.locator('#aa-desc').fill('Sent the proposal with the payroll scope and the custom salary sheet.')
    return d
  },
}, {
  label: 'meeting', design: panel(3),
  app: async (page) => {
    const d = await openActivity(page, 'Meeting')
    await d.locator('#aa-desc').fill('Demo went well. Two decision makers joined.')
    await d.getByRole('switch').last().check({ force: true })
    await d.getByRole('button', { name: 'Next week' }).click()
    return d
  },
}]

// step118: the photo dialog (design-reference/avatar-upload.html): "Adjust your photo" and "Not accepted".
const PNG1 = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')
const photoDialog = async (page, file) => {
  await page.getByRole('button', { name: 'Upload photo' }).click()
  const dlg = page.getByRole('dialog')
  await dlg.getByTestId('avatar-file').setInputFiles(file)
  await page.waitForTimeout(500)
  return dlg
}
REGIONS['avatar-upload'] = [
  { label: 'adjust', design: panel(0), app: (page) => photoDialog(page, { name: 'ok.png', mimeType: 'image/png', buffer: PNG1 }) },
  { label: 'not accepted', design: panel(2), app: (page) => photoDialog(page, { name: 'photo-large.heic', mimeType: 'image/heic', buffer: Buffer.alloc(8.2 * 1024 * 1024) }) },
]
