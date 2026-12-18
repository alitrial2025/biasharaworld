import {test,expect} from '@playwright/test';
import {createClient,type Session} from '@supabase/supabase-js';
import {randomUUID} from 'node:crypto';
const base=process.env.TEST_BASE_URL||'http://127.0.0.1:3002';
const admin=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.SUPABASE_SECRET_KEY!,{auth:{persistSession:false,autoRefreshToken:false}});
let session:Session;let userId='';let businessId='';
const email=`browser-${randomUUID()}@biashara-test.invalid`,password=randomUUID()+'Ab1!';
const storageKey='sb-'+new URL(process.env.NEXT_PUBLIC_SUPABASE_URL!).hostname.split('.')[0]+'-auth-token';
const slugs=['scanner','baskets','promotions','split-payments','returns','documents','register','stocktakes','expiry','variants','movements','transfers','compare','deliveries','loyalty','branches','online-shop','customer-portal','sync','preferences'];
test.describe.configure({mode:'default'});
test.beforeAll(async()=>{
 const created=await admin.auth.admin.createUser({email,password,email_confirm:true,user_metadata:{name:'Browser Owner'}});if(created.error)throw created.error;userId=created.data.user.id;
 const client=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,{auth:{persistSession:false,autoRefreshToken:false}});
 const login=await client.auth.signInWithPassword({email,password});if(login.error)throw login.error;session=login.data.session!;
 const r=await fetch(base+'/api/workspace',{method:'POST',headers:{Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},body:JSON.stringify({type:'createBusiness',profile:{name:'Browser Owner',business:'Browser verification',location:'Nairobi',type:'Retail shop'}})});const d=await r.json();expect(r.status,JSON.stringify(d)).toBe(200);businessId=d.workspace.businessId;
});
test.afterAll(async()=>{if(businessId){await admin.from('business_commands').delete().eq('business_id',businessId);await admin.from('businesses').delete().eq('id',businessId)}if(userId)await admin.auth.admin.deleteUser(userId)});
for(const slug of slugs)test(`empty authenticated business: ${slug}`,async({page})=>{
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(({key,value})=>localStorage.setItem(key,value),{key:storageKey,value:JSON.stringify(session)});
 await page.setViewportSize({width:390,height:844});await page.goto('/dashboard/'+slug);
 await expect(page.locator('.workspace-main h1')).toBeVisible({timeout:20000});
 await expect(page.locator('.workspace [role="alert"]')).toHaveCount(0);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
 expect(errors).toEqual([]);
});
test('new merchants keep their business name and review their plan after onboarding', async ({ page }) => {
  for (const target of [base, process.env.NEXT_PUBLIC_SUPABASE_URL!]) {
    expect(['localhost', '127.0.0.1']).toContain(new URL(target).hostname);
  }
  test.setTimeout(60000);
  let account = '', business = '';
  try {
    await page.goto('/signup?plan=business&industry=education');
    await page.screenshot({path:test.info().outputPath('signup.png'),fullPage:true});
    await page.getByLabel('Your name').fill('Amani Njeri');
    await page.getByLabel('Business name').fill('Maua Studio');
    await page.getByLabel('Email address').fill(`onboarding-${randomUUID()}@biashara-test.invalid`);
    await page.locator('input[name="password"]').fill(randomUUID() + 'Ab1!');
    await page.getByRole('checkbox').check();
    const signup = page.waitForResponse(r => r.url().includes('/auth/v1/signup') && r.request().method() === 'POST');
    await page.getByRole('button', { name: 'Create workspace' }).click();
    const result = await (await signup).json();
    account = result.user?.id ?? result.id;
    expect(account).toBeTruthy();
    await expect(page).toHaveURL(/onboarding\?plan=business&industry=education$/);
    await expect(page.getByLabel("Business type")).toHaveValue("education");
    await expect(page.getByLabel('Business name')).toHaveValue('Maua Studio');
    await page.getByLabel('Business type').selectOption('services');
    await page.getByLabel('Location').fill('Nairobi');
    await expect(page.getByText('Set up your first service')).toBeVisible();
    await page.reload();
    await expect(page.getByLabel('Location')).toHaveValue('Nairobi');
    await expect(page.getByLabel('Business type')).toHaveValue('services');
    await page.screenshot({path:test.info().outputPath('onboarding.png'),fullPage:true});
    await page.setViewportSize({width:360,height:780});
    await expect(page.getByText('Business website')).toBeVisible();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
    await page.screenshot({path:test.info().outputPath('onboarding-phone.png'),fullPage:true});
    await page.setViewportSize({width:1280,height:1440});
    const creation = page.waitForResponse(r => r.url().endsWith('/api/workspace') && r.request().method() === 'POST');
    await page.getByRole('button', { name: 'Open workspace' }).click();
    business = (await (await creation).json()).workspace.businessId;
    await expect(page.getByLabel('Preferred plan')).toHaveValue('business');
    await expect(page.getByRole('button', { name: 'Save plan preference' })).toBeEnabled();
    await page.getByRole('link',{name:'Continue business setup'}).click();
    await expect(page.getByRole('region', { name: 'Daily work' })).toContainText('Bookings today');
    const guide=page.getByRole('region',{name:'Business setup'});
    await expect(guide.getByText('Publish your website')).toBeVisible();
    await expect(guide.getByText('Optional')).toBeVisible();
    await expect(guide.getByText('Verify your organisation')).toHaveCount(0);
    await page.screenshot({path:test.info().outputPath('guide.png'),fullPage:true});
    await page.setViewportSize({width:1280,height:850});
    await guide.getByRole('button',{name:'Take the tour'}).click();
    const tour=page.getByRole('dialog',{name:'Workspace tour'});
    await tour.getByRole('button',{name:'Next',exact:true}).click();
    await expect(tour.getByRole('heading',{name:'Set up your first service'})).toBeVisible();
    await page.screenshot({path:test.info().outputPath('tour.png')});
    await tour.getByRole('button',{name:'Finish later'}).click();
    await page.reload();
    await guide.getByRole('button',{name:'Resume tour'}).click();
    await tour.getByRole('link',{name:'Open this step'}).click();
    await expect(page).toHaveURL(/dashboard\/bookings$/);
    await page.goto('/dashboard?setup=1');
    await guide.getByRole('link',{name:/Verify your identity/}).click();
    await page.getByLabel('Legal structure').selectOption('individual');
    await page.screenshot({path:test.info().outputPath('identity.png'),fullPage:true});
    await page.getByRole('button',{name:'Confirm legal structure'}).click();
    await expect(page.getByText("Individual or sole proprietor",{exact:true})).toBeVisible();
    await page.getByRole('link',{name:'Back to business setup'}).click();
    await guide.getByRole('link',{name:/M-Pesa for shop orders/}).click();
    await page.getByRole('checkbox',{name:'M-Pesa Buy Goods'}).check();
    await page.getByLabel('M-Pesa Buy Goods recipient name').fill('Maua Studio');
    await page.getByLabel('Till number').fill('011234');
    await page.setViewportSize({width:1280,height:1360});
    await page.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));
    await page.screenshot({path:test.info().outputPath('payments.png'),fullPage:true});
    await page.getByRole('button',{name:'Save payment methods'}).click();
    await expect(page.getByText('Direct payment methods saved.')).toBeVisible();
    await page.getByRole('link',{name:'Back to business setup'}).click();
    await expect(guide.getByText('Saved · verification needed')).toBeVisible();
    await guide.getByRole('link',{name:/Offer appointments/}).click();
    await page.getByRole('link',{name:'Complete verification'}).click();
    await expect(page).toHaveURL(/dashboard\/verification$/);
    await page.getByRole('link',{name:'Back to business setup'}).click();
    await expect(guide.getByText('Verify your organisation')).toHaveCount(0);
    await page.setViewportSize({width:320,height:740});
    await guide.getByRole('button',{name:'Resume tour'}).click();
    for(let step=0; step<4;step++)await tour.getByRole('button',{name:'Next',exact:true}).click();
    await tour.getByRole('button',{name:'Next',exact:true}).click();
    await expect(tour.getByRole('heading',{name:'Protect your account'})).toBeVisible();
    await expect(tour.getByRole('link',{name:'Open this step'})).toHaveAttribute('href','/dashboard/centre');
    await tour.getByRole('button',{name:'Finish tour'}).click();
    await expect(guide.getByRole('button',{name:'Replay tour'})).toBeVisible();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    await page.screenshot({path:test.info().outputPath('guide-phone.png'),fullPage:true});
  } finally {
    if (business) {
      await admin.from('business_commands').delete().eq('business_id', business);
      await admin.from('businesses').delete().eq('id', business);
    }
    if (account) await admin.auth.admin.deleteUser(account);
  }
});

test('pricing preserves the selected plan through sign-in and only saves on confirmation', async ({ page }) => {
  await page.goto('/pricing');
  await page.locator('.pricing-card').nth(1).getByRole('link', { name: 'Get started' }).click();
  await expect(page).toHaveURL(/signup\?plan=growth$/);
  await expect(page.locator('.selected-plan')).toContainText('Growth');
  await page.getByRole('link', { name: 'Log in', exact: true }).click();
  await expect(page).toHaveURL(/login[?]plan=growth$/);
  await expect(page.getByRole("button", {name: "Continue to workspace"})).toBeVisible();
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Continue to workspace' }).click();
  await expect(page.getByLabel('Preferred plan')).toHaveValue('growth');
  await expect(page.getByRole('button', { name: 'Save plan preference' })).toBeEnabled();
  await page.getByRole('button', { name: 'Save plan preference' }).click();
  await expect(page.getByText('Plan preference saved.')).toBeVisible();
  await page.goto('/dashboard/subscription');
  await expect(page.getByLabel('Preferred plan')).toHaveValue('growth');
  await expect(page.getByRole('button', { name: 'Save plan preference' })).toBeDisabled();
});

test('a restricted team member still gets shortcuts without inaccessible management tools', async ({ page }) => {
  await page.addInitScript(({ key, value }) => localStorage.setItem(key, value), { key: storageKey, value: JSON.stringify(session) });
  await page.route('**/api/workspace', async route => {
    const response = await route.fetch();
    const data = await response.json();
    data.workspace.state.profile.type = 'education';
    data.workspace.role = 'Viewer';
    await route.fulfill({ json: data });
  });
  await page.goto('/dashboard');
  await expect(page.getByRole('region', { name: 'Workspace tools' }).getByRole('link', { name: 'Customers' })).toBeVisible();
  await expect(page.getByRole('region',{name:'Business setup'})).toHaveCount(0);
  await page.getByRole('button', { name: /Search anything/ }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByPlaceholder('Search tools, products or customers…').fill('verification');
  await expect(dialog.getByText('Owner identity verification')).toHaveCount(0);
  await page.goto('/dashboard/expenses');
  await expect(page.locator('.workspace-main h1')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Record expense' })).toHaveCount(0);
});

test('owners can open payment activity from Reports and filter by order', async ({ page }) => {
 await page.addInitScript(({ key, value }) => localStorage.setItem(key, value), { key: storageKey, value: JSON.stringify(session) });
 await page.goto('/dashboard/reports');
 await page.getByRole('link', { name: 'Payment activity' }).click();
 await expect(page.getByRole('heading', { name: 'Payment activity' })).toBeVisible();
 await expect(page.getByText('No payments match this view.')).toBeVisible();
 await page.getByLabel('Payment status').selectOption('pending');
 await page.getByLabel('Order number').fill('123');
 const result = page.waitForResponse(response => response.url().includes('/api/payments/activity?status=pending&order=123'));
 await page.getByRole('button', { name: 'Filter payments' }).click();
 expect((await result).status()).toBe(200);
 await expect(page.getByText('No payments match this view.')).toBeVisible();
});
test('closed mobile navigation is hidden until opened', async ({ page }) => {
 await page.addInitScript(({ key, value }) => localStorage.setItem(key, value), { key: storageKey, value: JSON.stringify(session) });
 await page.setViewportSize({ width: 390, height: 844 });
 await page.goto('/dashboard');
 const menu = page.getByRole('button', { name: 'Open workspace navigation' });
 const sidebar = page.locator('#workspace-navigation');
 await expect(menu).toHaveAttribute('aria-expanded', 'false');
 await expect(sidebar).toBeHidden();
 await menu.press('Enter');
 await expect(menu).toHaveAttribute('aria-expanded', 'true');
 await expect(page.getByRole('navigation', { name: 'Business navigation' })).toBeVisible();
 await page.keyboard.press('Escape');
 await expect(menu).toHaveAttribute('aria-expanded', 'false');
 await expect(sidebar).toBeHidden();
});
test('company verification leads the owner to their required identity check', async ({ page }) => {
 await page.addInitScript(({ key, value }) => localStorage.setItem(key, value), { key: storageKey, value: JSON.stringify(session) });
 await page.route('**/api/company-verification', route => route.fulfill({ json: { enabled: true, requiresOwner: true } }));
 await page.goto('/dashboard/settings');
 await page.getByRole('link', { name: 'Kenyan company verification' }).click();
 await expect(page.getByRole('heading', { name: 'Kenyan company verification' })).toBeVisible();
 const ownerCheck = page.getByRole('link', { name: 'owner identity verification', exact: true });
 await expect(ownerCheck).toBeVisible();
 await expect(page.getByRole('button', { name: 'Start verification' })).toHaveCount(0);
 await ownerCheck.click();
 await expect(page.getByRole('heading', { name: 'Owner identity verification' })).toBeVisible();
 await page.getByLabel('Legal structure').selectOption('registered_entity');
 await page.getByRole('button', { name: 'Confirm legal structure' }).click();
 await expect(page.getByText('Company or other registered entity', { exact: true })).toBeVisible();
});
test('Paystack return checks the pending order with the server', async ({ page }) => {
 await page.addInitScript(({ key, value }) => localStorage.setItem(key, value), { key: storageKey, value: JSON.stringify(session) });
 let recorded = false;
 await page.route('**/api/portal/test-checkout', route => route.fulfill({ json: {
   business: 'Test merchant', customer: 'Test customer', balance: 0, points: 0, documents: [],
   orders: [{ id: 123, status: 'Delivered', total: 10000, paid: recorded, onlinePayment: recorded ? null : 'pending' }],
 } }));
 await page.route('**/api/payments/order/test-checkout', route => {
   expect(route.request().postDataJSON()).toEqual({ action: 'refresh', orderId: 123 });
   recorded = true;
   return route.fulfill({ json: { status: 'paid' } });
 });
 await page.goto('/portal/test-checkout?paymentOrder=123&status=success');
 await expect(page.getByRole('status')).toHaveText('Payment confirmed for order #123.');
 await expect(page.getByText(/Payment recorded/)).toBeVisible();
});
test('owners can reach the supplier, import and reconciliation workflows', async ({ page }) => {
 await page.addInitScript(({ key, value }) => localStorage.setItem(key, value), { key: storageKey, value: JSON.stringify(session) });
 await page.goto('/dashboard/suppliers');
 await page.getByRole('link', { name: 'Supplier network' }).click();
 await expect(page.getByRole('heading', { name: 'Supplier network' })).toBeVisible();
 await expect(page.getByText('No verified supplier listings match this search.')).toBeVisible();
 await page.goto('/dashboard/settings');
 await page.getByRole('link', { name: 'Import business records' }).click();
 await expect(page.getByRole('heading', { name: 'Import business records' })).toBeVisible();
 await expect(page.getByRole('button', { name: 'Download CSV template' })).toBeVisible();
 await page.goto('/dashboard/reports');
 await page.getByRole('link', { name: 'Financial overview' }).click();
 await expect(page.getByRole('heading', { name: 'Outstanding invoices and supplier bills' })).toBeVisible();
 await page.getByRole('link', { name: 'Reconcile settlements' }).click();
 await expect(page.getByRole('heading', { name: 'Settlement reconciliation' })).toBeVisible();
 await expect(page.getByText('No statement matches in this view.')).toBeVisible();
});
test('workspace actions and CSV import fit a narrow phone', async ({ page }) => {
 await page.addInitScript(({ key, value }) => localStorage.setItem(key, value), { key: storageKey, value: JSON.stringify(session) });
 await page.setViewportSize({ width: 320, height: 844 });
 const noHorizontalOverflow = () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

 for (const [section, action] of [['customers', 'Add customer'], ['reports', 'Financial overview']] as const) {
  await page.goto('/dashboard/' + section);
  const control = page.locator('.heading-actions').getByRole(section === 'reports' ? 'link' : 'button', { name: action });
  await expect(control).toBeInViewport();
  expect(await noHorizontalOverflow()).toBe(true);
 }

 await page.goto('/dashboard/imports');
 const csvText = page.getByLabel('CSV text', { exact: true });
 await expect(csvText).toBeVisible();
 expect(await noHorizontalOverflow()).toBe(true);
 const download = page.waitForEvent('download');
 await page.getByRole('button', { name: 'Download CSV template' }).click();
 expect((await download).suggestedFilename()).toBe('import-products.csv');
 const csv = 'name,sku,category,unit,price_kes,cost_kes,opening_stock,reorder_level\nPhone layout stock,LAYOUT-STOCK,Groceries,Pack,10,7,3,1';
 await page.getByLabel('CSV file', { exact: true }).setInputFiles({
  name: 'opening-stock.csv',
  mimeType: 'text/csv',
  buffer: Buffer.from(csv),
 });
 await expect(csvText).toHaveValue(csv);
 await page.getByRole('button', { name: 'Import records', exact: true }).click();
 await expect(page.getByRole('status').filter({ hasText: /Imported 1/ })).toBeVisible();
 await expect(csvText).toHaveValue('');
});
test('owners can save a service and find customer support notes', async ({ page }) => {
 await page.addInitScript(({ key, value }) => localStorage.setItem(key, value), { key: storageKey, value: JSON.stringify(session) });
 await page.goto('/dashboard/settings');
 await page.getByRole('link', { name: 'Services and bookings' }).click();
 await page.getByRole('button', { name: 'Add service' }).click();
 await page.getByLabel('Service name').fill('Fittings');
 await page.getByLabel('Duration (minutes)').fill('45');
 await page.getByLabel('Price (KES)').fill('250.50');
 await page.getByRole('button', { name: 'Save service' }).click();
 await expect(page.getByText('Service saved.', { exact: true })).toBeVisible();
 await expect(page.getByRole('button', { name: 'Edit Fittings' })).toBeVisible();
 await page.goto('/dashboard/customers');
 await page.getByRole('link', { name: 'Customer service notes' }).click();
 await expect(page.getByRole('heading', { name: 'Customer service notes' })).toBeVisible();
 await expect(page.getByText('Add a customer before saving a note.')).toBeVisible();
});
test('owners can plan sector work, persist status and open a sector shortcut on mobile', async ({ page }) => {
 await page.addInitScript(({ key, value }) => localStorage.setItem(key, value), { key: storageKey, value: JSON.stringify(session) });
 await page.setViewportSize({ width: 390, height: 844 });
 await page.goto('/dashboard/tools');
 await page.locator('.heading-actions').getByRole('link', { name: 'Industry workflows' }).click();
 await expect(page.getByRole('heading', { name: 'Industry workflows' })).toBeVisible();
 await page.getByRole('button', { name: 'Agriculture and farming' }).click();
 await page.getByRole('button', { name: 'Use starter: Harvest preparation' }).click();
 await expect(page.getByLabel('Work title')).toHaveValue('Harvest preparation');
 await page.getByLabel('Due date (optional)').fill('2020-05-04');
 await page.getByRole('button', { name: 'Add work item' }).click();
 const item = page.getByRole('listitem').filter({ has: page.getByRole('heading', { name: 'Harvest preparation' }) });
 await expect(item.getByText('Overdue')).toBeVisible();
 await item.getByRole('combobox').selectOption('completed');
 await expect(item.getByRole('combobox')).toHaveValue('completed');
 await page.getByRole('button', { name: 'Refresh work items' }).click();
 await expect(item.getByRole('combobox')).toHaveValue('completed');
 await expect(item.getByText('Overdue')).toHaveCount(0);
 await page.getByRole('button', { name: 'Transport and logistics' }).click();
 await expect(page.getByText('No work items')).toBeVisible();
 expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
 await page.getByRole('button', { name: 'Agriculture and farming' }).click();
 await page.getByRole('link', { name: 'Batches & expiry' }).click();
 await expect(page).toHaveURL(/\/dashboard\/expiry$/);
 await expect(page.locator('.workspace-main h1')).toBeVisible();
});
test('owners can log, export and void a trip cost on mobile', async ({ page }) => {
 await page.addInitScript(({ key, value }) => localStorage.setItem(key, value), { key: storageKey, value: JSON.stringify(session) });
 await page.setViewportSize({ width: 390, height: 844 });
 await page.goto('/dashboard/industries');
 const title = `Nairobi route ${randomUUID()}`;
 await page.getByLabel('Work title').fill(title);
 await page.getByRole('button', { name: 'Add work item' }).click();
 const item = page.getByRole('listitem').filter({ has: page.getByRole('heading', { name: title }) });
 await item.getByRole('button', { name: 'Records', exact: true }).click();
 const dialog = page.getByRole('dialog', { name: 'Work records' });
 await dialog.getByLabel('Record type').selectOption('trip_cost');
 await dialog.getByLabel('Description').fill('Fuel stop');
 await dialog.getByLabel('Amount (KES)').fill('425.50');
 await dialog.getByRole('button', { name: 'Save record' }).click();
 await expect(dialog.getByText('Record saved.', { exact: true })).toBeVisible();
 await expect(dialog.getByRole('heading', { name: 'Summary' })).toBeVisible();
 const record = dialog.getByRole('listitem').filter({ hasText: 'Fuel stop' });
 await expect(record).toContainText('425.50');
 await expect(dialog.getByRole('definition').filter({ hasText: 'KES 425.50' })).toBeVisible();
 await dialog.getByRole('button', { name: 'Close dialog' }).click();
 await item.getByRole('button', { name: 'Records', exact: true }).click();
 await expect(record.getByText('Fuel stop')).toBeVisible();
 await record.getByRole('button', { name: 'Void record' }).click();
 await record.getByRole('button', { name: 'Confirm void' }).click();
 await expect(record.getByText('Voided', { exact: true })).toBeVisible();
 await expect(record.getByRole('button', { name: 'Void record' })).toHaveCount(0);
 const [download] = await Promise.all([
  page.waitForEvent('download'),
  dialog.getByRole('button', { name: 'Download CSV' }).click(),
 ]);
 expect(download.suggestedFilename()).toBe('sector-records.csv');
 const stream = await download.createReadStream();
 const chunks: Buffer[] = [];
 for await (const chunk of stream) chunks.push(chunk);
 const csv = Buffer.concat(chunks).toString('utf8');
 expect(csv).toContain('"Voided (UTC)"');
 expect(csv).toContain('"Description","Fuel stop"');
 expect(csv).toContain('"Amount (KES)","425.50"');
 expect(await dialog.evaluate((element) => element.scrollWidth <= element.clientWidth + 1)).toBe(true);
});
test("owner can save, reload and remove direct payment destinations on mobile", async ({ page }) => {
  await page.addInitScript(({ key, value }) => localStorage.setItem(key, value), {
    key: storageKey,
    value: JSON.stringify(session),
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/dashboard/payments");
  const settings = page.getByRole("region", { name: "Direct payments" });
  const till = settings.getByRole("checkbox", { name: "M-Pesa Buy Goods" });
  const paybill = settings.getByRole("checkbox", { name: "M-Pesa Paybill" });
  const bank = settings.getByRole("checkbox", { name: "Bank transfer" });
  const fields = {
    "M-Pesa Buy Goods recipient name": "Browser Retail",
    "Till number": "001234",
    "M-Pesa Paybill recipient name": "Browser Retail",
    "Paybill number": "002345",
    "Paybill account reference": "BROWSER-SHOP",
    "Bank transfer recipient name": "Browser Retail",
    "Bank name": "Example Kenyan Bank",
    "Bank account number": "000123456",
  };
  for (const checkbox of [till, paybill, bank]) await checkbox.check();
  for (const [label, value] of Object.entries(fields)) {
    await settings.getByLabel(label, { exact: true }).fill(value);
  }
  const save = settings.getByRole("button", { name: "Save payment methods" });
  await save.click();
  await expect(settings.getByRole("status")).toHaveText("Direct payment methods saved.");
  await page.reload();
  for (const checkbox of [till, paybill, bank]) await expect(checkbox).toBeChecked();
  for (const [label, value] of Object.entries(fields)) {
    await expect(settings.getByLabel(label, { exact: true })).toHaveValue(value);
  }
  for (const checkbox of [till, paybill, bank]) await checkbox.uncheck();
  await save.click();
  await expect(settings.getByRole("status")).toHaveText("Direct payment methods saved.");
  await page.reload();
  for (const checkbox of [till, paybill, bank]) await expect(checkbox).not.toBeChecked();
});
test("a product dialog describes its purpose and returns focus after Escape", async ({ page }) => {
  await page.addInitScript(({ key, value }) => localStorage.setItem(key, value), { key: storageKey, value: JSON.stringify(session) });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/dashboard/inventory");
  const trigger = page.getByRole("button", { name: "Add product", exact: true });
  await trigger.click();
  const dialog = page.getByRole("dialog", { name: "Add product" });
  await expect(dialog).toHaveAccessibleDescription("Add a product and its opening stock to this branch.");
  const input = dialog.getByLabel("Product name");
  await input.fill("Unsaved product");
  const heading = await dialog.getByRole("heading", { name: "Add product" }).boundingBox();
  if (!heading) throw new Error("Product dialog heading did not render.");
  await page.mouse.move(heading.x + 5, heading.y + 5);
  await page.mouse.down();
  await page.mouse.move(1, 1);
  await page.mouse.up();
  await expect(input).toHaveValue("Unsaved product");
  await page.keyboard.press("Escape");
  await expect(dialog).not.toBeVisible();
  await expect(trigger).toBeFocused();
});
test('real sign-in, product creation and sign-out',async({page})=>{
 await page.goto('/login');await page.getByLabel('Email address').fill(email);await page.getByLabel('Password',{exact:true}).fill(password);await page.getByRole('button',{name:'Continue to workspace'}).click();await expect(page.locator('.workspace-main h1')).toContainText('Browser',{timeout:20000});
 await page.goto('/dashboard/inventory');await page.getByRole('button',{name:'Add product',exact:true}).click();const dialog=page.getByRole('dialog');await dialog.getByLabel('Product name').fill('Actual inventory');await dialog.getByLabel('Pack size').fill('1 unit');await dialog.getByLabel('Selling price (KES)').fill('100');await dialog.getByLabel('Cost price (KES)').fill('60');await dialog.getByLabel('Stock quantity').fill('5');await dialog.getByRole('button',{name:'Add product',exact:true}).click();await expect(dialog).not.toBeVisible({timeout:20000});await expect(page.locator('tbody')).toContainText('Actual inventory');
 await page.reload();await expect(page.locator('tbody')).toContainText('5 units');
 await page.goto('/dashboard/preferences');
 await page.getByLabel('Appearance').selectOption('dark');
 await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

 await page.getByRole('link', { name: 'BiasharaOS home' }).click();
 await expect(page).toHaveURL('/');
 const header = page.locator('.site-header');
 await expect(header.getByRole('link', { name: 'Open workspace', exact: true })).toBeVisible();
 await expect(header.getByRole('link', { name: 'Log in', exact: true })).toHaveCount(0);
 await expect(page.getByText(/explore the demo|take the demo for a spin/i)).toHaveCount(0);
 await page.reload();
 await expect(header.getByRole('link', { name: 'Open workspace', exact: true })).toBeVisible();
 await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
 await page.setViewportSize({ width: 320, height: 720 });
 await header.getByRole('link', { name: 'Open workspace', exact: true }).click();
 await expect(page).toHaveURL('/dashboard');
 await page.goto('/dashboard/customer-service');
 await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
 const notesPanel = page.locator('.workspace-main .settings-panel').first();
 await expect(notesPanel).toBeVisible();
 expect(await notesPanel.evaluate(panel => Number.parseFloat(getComputedStyle(panel).paddingInlineStart))).toBeGreaterThanOrEqual(14);
 expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(321);

 await page.goto('/dashboard/preferences');
 await page.getByLabel('Appearance').selectOption('light');
 await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
 await page.setViewportSize({ width: 1050, height: 820 });
 await page.goto('/');
 await header.getByRole('button', { name: 'Sign out', exact: true }).click();
 await expect(header.getByRole('link', { name: 'Log in', exact: true })).toBeVisible();
 await page.reload();
 await expect(header.getByRole('link', { name: 'Log in', exact: true })).toBeVisible();
 await page.goto('/dashboard');
 await expect(page).toHaveURL(/login/);
});
test('unauthenticated workspace and customer portal stay private',async({page})=>{
 await page.goto('/dashboard');await expect(page).toHaveURL(/login/);
 await page.goto('/portal/6');await expect(page.locator('main [role="alert"]')).toContainText('Sign in');await expect(page.getByText('Mary Wambui')).toHaveCount(0);
});

test('onboarding shows sector tools and keeps other tools searchable', async ({ page }) => {
 const email = `industry-ui-${randomUUID()}@biashara-test.invalid`;
 const password = randomUUID() + 'Ab1!';
 const created = await admin.auth.admin.createUser({ email, password, email_confirm: true });
 if (created.error) throw created.error;
 const id = created.data.user.id;
 let business = '';
 try {
  const client = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
  const login = await client.auth.signInWithPassword({ email, password });
  if (login.error) throw login.error;
  const currentSession = login.data.session!;
  await page.addInitScript(({ key, value }) => localStorage.setItem(key, value), { key: storageKey, value: JSON.stringify(currentSession) });
  await page.goto('/onboarding');
  await expect(page.getByLabel('Business type')).toHaveValue('');
  expect(await page.getByLabel('Business type').locator('option').count()).toBeGreaterThan(15);
  await page.getByLabel('Business name').fill('Workspace Insurance');
  await page.getByLabel('Business type').selectOption('insurance');
  await page.getByLabel('Location').fill('Nairobi');
  const result = page.waitForResponse(response => response.url().endsWith('/api/workspace') && response.request().method() === 'POST');
  await page.getByRole('button', { name: 'Open workspace' }).click();
  business = (await (await result).json()).workspace.businessId;
  await expect(page).toHaveURL(/dashboard$/);
  const setup = page.getByRole('region',{name:'Business setup'});
  await expect(setup.getByRole('link',{name:'Record your first policy'})).toHaveAttribute('href','/dashboard/industry?module=policies');
  await expect(page.getByRole('link', { name: 'Claims', exact: true })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Business navigation' }).getByRole('link', { name: 'Inventory' })).toHaveCount(0);
  await page.getByRole('button', { name: /Search anything/ }).click();
  const dialog = page.getByRole('dialog', { name: 'Search workspace' });
  await dialog.getByPlaceholder('Search tools, products or customers…').fill('inventory');
  await dialog.getByRole('button', { name: 'Inventory', exact: true }).click();
  await expect(page).toHaveURL(/dashboard\/inventory$/);
  await page.goto('/dashboard/tools');
  const tools = page.locator('.workspace-main');
  await expect(tools.getByRole('link', { name: 'Industry operations' })).toBeVisible();
  await expect(tools.getByRole('link', { name: /inventory|cash register|shop builder/i })).toHaveCount(0);
  await page.goto('/dashboard');
  const daily = page.getByRole('region', { name: 'Daily work' });
  await expect(daily.getByRole('link', { name: 'Claims awaiting review 0', exact: true })).toBeVisible();
  await daily.getByRole('link', { name: 'Policies ending within 30 days or expired 0', exact: true }).click();
  await expect(page).toHaveURL(/module=policies&view=attention$/);
  await expect(page.locator('#workspace-navigation nav [aria-current="page"]')).toHaveAttribute('href', /module=policies/);
  await expect(page.getByLabel('Policy number')).toHaveCount(0);
  await page.getByRole('link', { name: 'All records', exact: true }).click();
  await page.getByLabel('Policy number').fill('POL-UI-1');
  await page.getByLabel('Policyholder name or reference').fill('Customer 100');
  await page.getByLabel('Coverage', { exact: true }).fill('Building');
  await page.getByLabel('Coverage start').fill('2026-01-01');
  await page.getByLabel('Coverage end').fill('2026-01-02');
  await page.getByLabel('Agreed premium (KES)').fill('318.75');
  await page.getByRole('button', { name: 'Save record' }).click();
  await expect(page.getByRole('heading', { name: 'POL-UI-1' })).toBeVisible();
  await page.getByRole('button', { name: 'Mark as active' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Saved · Active' })).toBeVisible();
  await page.goto('/dashboard');
  await setup.getByRole('button',{name:'View setup'}).click();
  await expect(setup.getByRole('link',{name:/Record your first policy/})).toContainText('Added');
  await expect(daily.getByRole('link', { name: 'Policies ending within 30 days or expired 1', exact: true })).toBeVisible();
  await expect(daily.getByRole("link",{name:"BiasharaAI"})).toHaveCount(0);
  await page.goto("/dashboard/assistant");
  const summary = page.locator('.message-assistant');
  await page.getByRole('button', { name: 'Which policies need renewal attention?' }).click();
  await expect(summary).toContainText('Policies ending within 30 days or expired: 1');
  await summary.getByRole('link', { name: 'Policies ending within 30 days or expired' }).click();
  await expect(page.getByRole('heading', { name: 'POL-UI-1' })).toBeVisible();
  await page.goto('/dashboard/settings');
  await expect(page.getByLabel('Business type')).toHaveValue('insurance');
 } finally {
  if (business) {
   await admin.from('business_commands').delete().eq('business_id', business);
   await admin.from('businesses').delete().eq('id', business);
  }
  await admin.auth.admin.deleteUser(id);
 }
});

test('issued tickets download as guest-ready barcode images', async ({ page }, testInfo) => {
 const client = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
 const login = await client.auth.signInWithPassword({ email, password });
 if (login.error) throw login.error;
 const ticketSession = login.data.session!;
 const headers = { Authorization: 'Bearer ' + ticketSession.access_token, 'Content-Type': 'application/json' };
 async function api(path: string, input?: unknown) {
  const response = await fetch(base + path, { method: input ? 'POST' : 'GET', headers, body: input ? JSON.stringify(input) : undefined });
  const data = await response.json();
  expect(response.status, JSON.stringify(data)).toBe(200);
  return data;
 }
 async function changeIndustry(type: string) {
  const { workspace } = await api('/api/workspace');
  await api('/api/workspace', { revision: workspace.revision, requestId: randomUUID(), command: { type: 'updateProfile', profile: { type } } });
 }
 const command = (input: Record<string, unknown>) => api('/api/industry', { ...input, sector: 'entertainment', requestId: randomUUID() });
 async function add(module: string, name: string, values: Record<string, string | number>) {
  await command({ action: 'create', module, name, values });
  const { records } = await api('/api/industry');
  return records.find((record: { name: string }) => record.name === name);
 }
 await changeIndustry('entertainment');
 try {
  const event = await add('events', 'Saturday concert', { venue: 'City hall' });
  await command({ action: 'transition', id: event.id, from: event.status, status: 'Scheduled' });
  const show = await add('showtimes', 'Concert showtime', {
   event: event.id, start: new Date().toISOString(), end: new Date(Date.now() + 3600_000).toISOString(), room: 'Main stage',
  });
  await page.addInitScript(({ key, value }) => localStorage.setItem(key, value), { key: storageKey, value: JSON.stringify(ticketSession) });
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto('/dashboard/industry?module=seats');
  await page.getByText('Add numbered seats', { exact: true }).click();
  await page.getByLabel('Showtime for seat range').selectOption(show.id);
  await page.getByLabel('Section for seat range').fill('Main floor');
  await page.getByLabel('Row name').fill('A');
  await page.getByLabel('Number of seats').fill('3');
  await page.getByRole('button', { name: 'Create seat range' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Seats added: 3' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'A-3', exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(321);
  const { records } = await api('/api/industry');
  const seat = records.find((record: { name: string }) => record.name === 'A-1');
  const ticket = await add('tickets', 'Guest booking 1', { seat: seat.id, guest: 'Guest ref 1', amount: 0 });
  await command({ action: 'transition', id: ticket.id, from: ticket.status, status: 'Issued' });
  await page.goto('/dashboard/industry?module=tickets');
  const booking = page.getByRole('article').filter({ hasText: 'Guest booking 1' });
  await expect(booking.getByText(ticket.code)).toBeVisible();
  const downloadEvent = page.waitForEvent('download');
  await booking.getByRole('button', { name: 'Download ticket' }).click();
  const download = await downloadEvent;
  expect(download.suggestedFilename()).toBe(`biashara-ticket-${ticket.code}.png`);
  const file = await download.createReadStream();
  const chunks: Buffer[] = [];
  for await (const chunk of file) chunks.push(chunk);
  const png = Buffer.concat(chunks);
  expect(png.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([920, 460]);
  await testInfo.attach('Sample admission ticket', { body: png, contentType: 'image/png' });
 } finally {
  await changeIndustry('Retail shop');
 }
});

test("commerce home shows branch tasks and links the assistant to the same fulfilment queue", async ({ page }) => {
  const client = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
  const login = await client.auth.signInWithPassword({ email, password });
  if (login.error) throw login.error;
  const actor = login.data.session!;
  const result = await fetch(base + "/api/workspace", { headers: { Authorization: "Bearer " + actor.access_token } });
  expect(result.status).toBe(200);
  const initial = await result.json();
  await page.addInitScript(({ key, value }) => localStorage.setItem(key, value), { key: storageKey, value: JSON.stringify(actor) });
  const orders = [
    { id: 301, branch: "main", status: "New", customer: "Local customer" },
    { id: 302, branch: "main", status: "Delivered", customer: "Past customer" },
    { id: 303, branch: "east", status: "Packing", customer: "East customer" },
  ].map(order => ({ ...order, lines: [], address: "", total: 0, fee: 0, paid: false, packed: [], events: [] }));
  let type = "retail", role = "Owner";
  await page.route("**/api/workspace", async (route) => {
    if (route.request().method() !== "GET") return route.continue();
    const data = structuredClone(initial);
    data.workspace.role = role;
    data.workspace.state.profile.type = type;
    data.workspace.state.products = [
      { id: 250, name: "Bulk flour", size: "20 kg", category: "Food", sku: "FLOUR", price: 2400, cost: 2000, stock: 15, reorder: 20, art: 0 },
    ];
    data.workspace.state.operations.branches.push({ id: "east", name: "East", location: "Nairobi" });
    data.workspace.state.operations.deliveries = orders;
    data.workspace.state.operations.preferences.theme = type === "retail" ? "light" : "dark";
    await route.fulfill({ json: data });
  });
  await page.setViewportSize({ width: 320, height: 740 });
  const daily = page.getByRole("region", { name: "Daily work" });
  for (const [sector, member, labels] of [
    ["retail", "Cashier", ["Record a sale", "Stock at reorder level 1", "Cash register"]],
    ["supermarket", "Manager", ["Batches due within 14 days or expired 0", "Draft stocktakes 0", "Incoming branch transfers 0"]],
    ["wholesale", "Owner", ["Draft purchase orders 0", "Issued invoices with a balance 0", "Supplier network"]],
    ["online", "Viewer", ["Orders in fulfilment 1", "Stock at reorder level 1"]],
    ["online", "Owner", ["Orders in fulfilment 1", "Stock at reorder level 1", "Shop builder"]],
  ] as const) {
    type = sector;
    role = member;
    await page.goto("/dashboard");
    await expect(daily.locator(".commerce-action")).toHaveCount(labels.length);
    for (const label of labels) await expect(daily.getByRole("link", { name: label, exact: true })).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("data-theme", sector === "retail" ? "light" : "dark");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(321);
  }
  await expect(daily.getByRole("link", { name: "Contact support" })).toHaveAttribute("href", "/contact");
  await expect(daily.getByRole("link",{name:"BiasharaAI"})).toHaveCount(0);
  await page.goto("/dashboard/assistant");
  await page.getByRole("button", { name: "How many online orders need handling?" }).click();
  const summary = page.locator(".message-assistant");
  await expect(summary).toContainText("Orders in fulfilment: 1");
  await summary.getByRole("link", { name: "Orders in fulfilment" }).click();
  await expect(page.getByRole("button", { name: /Local customer/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /Past customer|East customer/ })).toHaveCount(0);
  await page.getByRole("button", { name: "All orders", exact: true }).click();
  await expect(page.getByRole("button", { name: /Past customer/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /East customer/ })).toHaveCount(0);
});

test("professional and property dashboards open focused work on a phone", async ({ page }) => {
  test.setTimeout(45_000);
  const client = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
  const login = await client.auth.signInWithPassword({ email, password });
  if (login.error) throw login.error;
  const actor = login.data.session!;
  const headers = { Authorization: "Bearer " + actor.access_token, "Content-Type": "application/json" };
  async function api(path: string, input?: unknown) {
    const response = await fetch(base + path, { method: input ? "POST" : "GET", headers, body: input ? JSON.stringify(input) : undefined });
    const payload = await response.json();
    expect(response.status, JSON.stringify(payload)).toBe(200);
    return payload;
  }
  let revision = (await api("/api/workspace")).workspace.revision;
  async function command(input: unknown) {
    const payload = await api("/api/workspace", { revision, requestId: randomUUID(), command: input });
    revision = payload.workspace.revision;
    return payload.result.id;
  }
  await page.addInitScript(({ key, value }) => localStorage.setItem(key, value), { key: storageKey, value: JSON.stringify(actor) });
  await page.setViewportSize({ width: 320, height: 740 });
  const daily = page.getByRole("region", { name: "Daily work" });
  try {
    await command({ type: "updateProfile", profile: { type: "services" } });
    const customerId = await command({ type: "addCustomer", customer: { name: "Calendar customer", phone: "", email: "", balance: 0, purchases: 0, color: "mint" } });
    const setup = (await api("/api/workspace")).workspace;
    const memberId = setup.state.members.find((member: { role: string }) => member.role === "Owner").id;
    const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Nairobi", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
    for (const [name, hour] of [["Morning assessment", "09:00"], ["Afternoon consultation", "14:00"]]) {
      const serviceId = await command({ type: "saveService", name, duration: 30, priceMinor: 48000, active: true });
      const booking = await command({ type: "scheduleBooking", serviceId, customerId, memberId, startsAt: day + "T" + hour + ":00+03:00" });
      if (hour === "14:00") {
        await command({ type: "bookingStatus", id: booking, status: "In progress" });
        await command({ type: "bookingStatus", id: booking, status: "Completed" });
      }
    }
    await page.goto("/dashboard");
    await daily.getByRole("link", { name: "Bookings today 1" }).click();
    await expect(page.getByRole("heading", { name: "Morning assessment" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Afternoon consultation" })).toHaveCount(0);
    await page.getByRole("link", { name: "All bookings", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Afternoon consultation" })).toBeVisible();

    await command({ type: "updateProfile", profile: { type: "real-estate" } });
    async function create(module: string, name: string, values: unknown) {
      await api("/api/industry", { action: "create", module, name, values, requestId: randomUUID(), sector: "real-estate" });
      return (await api("/api/industry")).records.find((record: { name: string }) => record.name === name).id;
    }
    const property = await create("properties", "Mobile estate", { address: "Nairobi", unit: "1B" });
    await create("maintenance", "Check the entrance lock", { property, summary: "Lock sticks", due: day });
    await page.goto("/dashboard");
    await daily.getByRole("link", { name: "Open maintenance 1" }).click();
    await expect(page.getByRole("heading", { name: "Check the entrance lock" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(321);
    await page.getByRole("button", { name: "Mark as in progress" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Saved · In progress" })).toBeVisible();
    await page.getByRole("button", { name: "Mark as resolved" }).click();
    await expect(page.getByRole("heading", { name: "Check the entrance lock" })).toHaveCount(0);
    await page.goto("/dashboard");
    await expect(daily.getByRole("link", { name: "Open maintenance 0" })).toBeVisible();
  } finally {
    await command({ type: "updateProfile", profile: { type: "retail" } });
  }
});

test("manufacturing staff can allocate an eligible material lot on a phone", async ({
  page,
}) => {
  const client = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
  const login = await client.auth.signInWithPassword({ email, password });
  if (login.error) throw login.error;
  const actor = login.data.session!;
  const headers = {
    Authorization: `Bearer ${actor.access_token}`,
    "Content-Type": "application/json",
  };
  async function api(path: string, body?: unknown) {
    const response = await fetch(base + path, {
      method: body ? "POST" : "GET",
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await response.json();
    expect(response.status, JSON.stringify(data)).toBe(200);
    return data;
  }
  async function profile(type: string) {
    const { workspace } = await api("/api/workspace");
    await api("/api/workspace", {
      revision: workspace.revision,
      requestId: randomUUID(),
      command: { type: "updateProfile", profile: { type } },
    });
  }
  function industry(body: object) {
    return api("/api/industry", {
      sector: "manufacturing",
      requestId: randomUUID(),
      ...body,
    });
  }
  const date = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Nairobi",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  try {
    await profile("manufacturing");
    await industry({
      action: "create",
      module: "batches",
      name: "Packing batch",
      values: { product: "Gift boxes", quantity: 8, due: date },
    });
    for (const name of ["Cleared card stock", "Stock awaiting inspection"])
      await industry({
        action: "create",
        module: "material-lots",
        name,
        values: {
          material: "Card",
          supplier: "Received lot",
          received: date,
          quantity: 20,
          unit: "sheets",
        },
      });
    const { records } = await api("/api/industry");
    const lot = records.find(
      (item: { name: string }) => item.name === "Cleared card stock",
    );
    const batch = records.find(
      (item: { name: string }) => item.name === "Packing batch",
    );
    await industry({
      action: "transition",
      id: lot.id,
      from: lot.status,
      status: "Available",
    });

    await page.addInitScript(
      ({ key, value }) => localStorage.setItem(key, value),
      { key: storageKey, value: JSON.stringify(actor) },
    );
    await page.setViewportSize({ width: 320, height: 740 });
    await page.goto("/dashboard/industry?module=material-lots");
    await page.getByLabel("Record type").selectOption("batch-inputs");
    await expect(page).toHaveURL(/module=batch-inputs$/);
    const form = page.locator("form.industry-form");
    await expect(form.getByLabel("Material lot").locator("option")).toHaveText([
      "Choose material lot",
      "Cleared card stock · Available",
    ]);
    await form.getByLabel("Allocation reference").fill("Phone allocation");
    await form.getByLabel("Production batch").selectOption(batch.id);
    await form.getByLabel("Material lot").selectOption(lot.id);
    await form.getByLabel("Quantity in lot units").fill("5");
    await form.getByRole("button", { name: "Save record" }).click();
    await expect(
      page.getByRole("heading", { name: "Phone allocation" }),
    ).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(321);
  } finally {
    await profile("retail");
  }
});


test('scan a real shelf label, retry an interrupted basket update, and record a split sale once', async ({page}) => {
  const client = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
  const login = await client.auth.signInWithPassword({email,password});
  if (login.error) throw login.error;
  const actor = login.data.session!;
  await page.addInitScript(({key,value}) => localStorage.setItem(key,value), {key:storageKey,value:JSON.stringify(actor)});
  const headers = {Authorization:'Bearer '+actor.access_token,'Content-Type':'application/json'};
  const getWorkspace = async () => {
    const response = await fetch(base+'/api/workspace',{headers});
    expect(response.status).toBe(200);
    return (await response.json()).workspace;
  };
  const initial = await getWorkspace();
  const product = {name:'Green tea', size:'100 g', sku:'TEA-GREEN', category:'Pantry',price:125.50,cost:100,stock:3,reorder:1,art:0};
  const add = await fetch(base+'/api/workspace', {method:'POST',headers,body:JSON.stringify({
    revision:initial.revision,requestId:randomUUID(),command:{type:'addProduct',product},
  })});
  expect(add.status).toBe(200);
  await page.goto('/dashboard/scanner');
  const label = page.locator('.barcode-label').filter({hasText:product.name});
  const svg = label.locator('svg[aria-label^="EAN-13"]');
  await expect(svg).toBeVisible();
  const code = (await svg.getAttribute('aria-label'))!.split(' ').pop()!;
  // Feed the printed bars to the actual decoder via a camera-shaped video stream.
  await svg.evaluate(element => {
    const canvas = document.createElement('canvas');
    canvas.width = 640; canvas.height = 360;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = 'white'; ctx.fillRect(0,0,640,360);
    ctx.fillStyle = 'black';
    element.querySelectorAll('rect').forEach(rect => ctx.fillRect(90+Number(rect.getAttribute('x'))*4,50,4,260));
    Object.defineProperty(navigator.mediaDevices, 'getUserMedia', {value: async () => {
      const stream = canvas.captureStream(10);
      const timer = setInterval(() => {
        if (!stream.active) clearInterval(timer);
        else ctx.fillRect(0,0,1,1);
      }, 100);
      return stream;
    }});
  });
  await page.getByRole('button',{name:'Scan with camera'}).click();
  await expect(page.locator('.scan-result')).toContainText(product.name,{timeout:12000});
  await expect(page.getByLabel('Barcode or SKU')).toHaveValue(code);
  await expect(page.locator('video')).toHaveCount(0);
  await page.route('**/api/workspace',async route => {
    if(route.request().method()!=='POST')return route.continue();
    await route.fetch();
    await route.abort();
  },{times:1});
  await page.getByRole('button',{name:'Add to basket'}).click();
  await expect(page.getByRole('button',{name:'Retry saved request'})).toBeVisible();
  await page.reload();
  await page.getByRole('button',{name:'Retry saved request'}).click();
  await expect(page.getByRole('button',{name:'Retry saved request'})).toHaveCount(0);
  await page.getByRole('button',{name:/Search anything/}).click();
  await page.getByPlaceholder('Search tools, products or customers…').fill(code);
  await page.getByRole('button',{name:/Green tea · TEA-GREEN/}).click();
  await expect(page.locator('tbody')).toContainText(product.sku);
  await page.goto('/dashboard/sales/new');
  await expect(page.locator('.cart-lines')).toContainText(product.name);
  await page.getByRole('button',{name:'Scan barcode'}).click();
  await page.getByLabel('Barcode or SKU').fill('tea-green');
  await page.getByRole('button',{name:'Find & add product'}).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByLabel('Split payment across methods').check();
  await page.getByLabel('M-Pesa portion (KES)').fill('150');
  await page.getByRole('button',{name:'Record received payment'}).click();
  await expect(page.locator('.workspace-main').getByRole('alert')).toContainText('Payment portions must equal');
  await page.getByLabel('Cash portion (KES)').fill('100.75');
  await page.getByLabel('Bank transfer portion (KES)').fill('0.25');
  await page.getByRole('button',{name:'Record received payment'}).click();
  await expect(page.getByRole('dialog')).toContainText('Recorded receipt');
  const final = await getWorkspace();
  expect(final.state.products.find((p:{sku:string})=>p.sku===product.sku).stock).toBe(1);
  expect(final.state.sales.length).toBe(initial.state.sales.length+1);
  expect(final.state.operations.receipts[0].payments).toContainEqual({method:'Bank transfer',amount:25});
});

test("unconfirmed signup offers recovery and preserves the plan without sending mail",async({page})=>{
  await page.route("**/auth/v1/signup**",route=>route.fulfill({json:{id:randomUUID(),email:"confirmation@biashara-test.invalid"}}));
  await page.route("**/auth/v1/resend**",route=>route.fulfill({json:{}}));
  await page.goto("/signup?plan=growth");
  await page.getByLabel("Your name").fill("Maua");
  await page.getByLabel("Business name").fill("Maua Design");
  await page.getByLabel("Email address").fill("confirmation@biashara-test.invalid");
  await page.locator('input[name="password"]').fill(randomUUID()+"Aa1!");
  await page.getByRole("checkbox").check();
  await page.getByRole("button",{name:"Create workspace"}).click();
  await expect(page.getByRole("heading",{name:"Check your email"})).toBeVisible();
  const resend=page.waitForRequest(request=>request.url().includes("/auth/v1/resend"));
  await page.getByRole("button",{name:"Resend confirmation"}).click();
  expect(new URL((await resend).url()).searchParams.get("redirect_to")).toBe(base+"/auth/callback?plan=growth");
  await expect(page.getByText(/new link is on its way/)).toBeVisible();
  await page.getByRole("link",{name:"Back to sign in"}).click();
  await expect(page).toHaveURL(base+"/login?plan=growth");
});

test("a signed-out owner returns to the requested payment settings",async({page})=>{
  await page.goto("/dashboard/payments");
  await expect(page).toHaveURL(/login\?next=%2Fdashboard%2Fpayments/);
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password",{exact:true}).fill(password);
  await page.getByRole("button",{name:"Continue to workspace"}).click();
  await expect(page.getByRole("heading",{name:"Receive payments"})).toBeVisible();
});

test("simulated provider handoff respects consent and representative review before settlement", async ({page})=>{
  // An earlier sign-out revokes the suite’s original session. Enter through normal sign-in.
  let status="Expired";
  let merchantStatus="owner_identity_required";
  let review="Pending";
  await page.route("**/api/identity-verification",route=>route.fulfill({json:{
    enabled:true,status,merchantStatus,legalStructure:"registered_entity"
  }}));
  await page.route("**/api/company-verification",route=>route.fulfill({json:{
    enabled:true,status:"Approved",merchantStatus,kenyaRegistryPassed:true,representativeReview:review
  }}));
  let settlement="pending";
  await page.route("**/api/payments/settlement",route=>route.fulfill({json:{
    status:settlement,bankName:"Example bank",lastFour:"0001"
  }}));
  await page.goto("/dashboard/verification");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password",{exact:true}).fill(password);
  await page.getByRole("button",{name:"Continue to workspace"}).click();
  const start=page.getByRole("button",{name:"Start verification"});
  await expect(start).toBeDisabled();
  await page.getByRole("checkbox").check();
  await expect(start).toBeEnabled();
  status="In Progress";
  await start.click();
  await expect(page.getByRole("button",{name:"Resume verification"})).toBeVisible();
  status="Approved";merchantStatus="company_verification_required";
  await page.getByRole("button",{name:"Resume verification"}).click();
  await page.getByRole("link",{name:"Verify organisation"}).click();
  await expect(page.getByText(/reviewer will check your authority/)).toBeVisible();
  await expect(page.getByRole("link",{name:"Set up payments"})).toHaveCount(0);
  review="Declined";
  await page.getByRole("button",{name:"Refresh status"}).click();
  await expect(page.getByText(/representative review was declined/)).toBeVisible();
  await expect(page.getByRole("link",{name:"Set up payments"})).toHaveCount(0);
  review="Approved";merchantStatus="verified";
  await page.getByRole("button",{name:"Refresh status"}).click();
  await page.getByRole("link",{name:"Set up payments"}).click();
  await expect(page.getByText(/Paystack must verify the account/)).toBeVisible();
  settlement="connected";
  await page.getByRole("button",{name:"Check settlement status"}).click();
  await expect(page.getByText(/Settlement account verified/)).toBeVisible();
});

test("an expired session retains a safe verification return link", async ({page})=>{
  await page.addInitScript(({key,value})=>localStorage.setItem(key,value),{key:storageKey,value:JSON.stringify(session)});
  await page.route("**/api/workspace",route=>route.fulfill({status:401,json:{error:"Your session expired. Please sign in again."}}));
  await page.goto("/dashboard/company-verification");
  await expect(page.getByRole("link",{name:"Sign in"})).toHaveAttribute("href","/login?next=%2Fdashboard%2Fcompany-verification");
});

test("mobile billing keeps a pending checkout separate from a saved preference", async ({page},testInfo)=>{
  await page.setViewportSize({width:375,height:820});
  let checked=false;
  await page.route("**/api/subscription", async route=>{
    const body=route.request().postDataJSON();
    if(body?.action==="refresh") checked=true;
    const result={plans:[{id:"starter",label:"Starter"},{id:"growth",label:"Growth"},{id:"business",label:"Business"}]};
    await route.fulfill({json:{...result,
      subscription:checked?{activePlan:"growth",requestedPlan:null,status:"active",periodEndsAt:"2030-01-01T00:00:00Z"}:
        {activePlan:null,requestedPlan:"business",status:"pilot",periodEndsAt:null},
      billing:{enabled:true,test:true,pending:checked?null:{plan:"growth",ready:true,amountMinor:50000},
        lastPayment:checked?{plan:"growth",amountMinor:50000,paidAt:"2029-12-01T00:00:00Z"}:null}
    }});
  });
  await page.goto("/dashboard/subscription");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password",{exact:true}).fill(password);
  await page.getByRole("button",{name:"Continue to workspace"}).click();
  await expect(page.getByRole("button",{name:"Resume checkout"})).toBeVisible();
  await expect(page.getByText(/Requested plan.*Business/)).toBeVisible();
  await expect(page.getByText(/Growth.*KES 500 pending/)).toBeVisible();
  await expect(page.locator(".toast")).toHaveCount(0);
  await page.locator(".settings-panel").screenshot({path:testInfo.outputPath("pending-billing.png")});
  await page.getByRole("button",{name:"Check payment status"}).click();
  await expect(page.getByText(/Last payment.*Growth/)).toBeVisible();
  await expect(page.getByRole("button",{name:"Resume checkout"})).toHaveCount(0);
  await expect(page.getByRole("button",{name:"Pay KES 500 for Growth"})).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
});

test("retail work queues retain a hold and reconcile collection on mobile",async ({page},info)=>{
  await page.setViewportSize({width:375,height:812});
  const client = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {auth:{persistSession:false,autoRefreshToken:false}});
  const login = await client.auth.signInWithPassword({email,password});
  if(login.error) throw login.error;
  const actor=login.data.session!;
  const headers = {Authorization:"Bearer "+actor.access_token};
  const initial = await page.request.get(base+"/api/workspace",{headers});
  const {workspace} = await initial.json();
  const product = {name:"Canvas tote",size:"Medium",sku:"TOTE-1",category:"Bags",price:540.25,cost:230,stock:5,reorder:1,art:0};
  const added = await page.request.post(base+"/api/workspace",{headers,data:{
    revision:workspace.revision,requestId:randomUUID(),command:{type:"addProduct",product},
  }});
  expect(added.status()).toBe(200);
  await page.addInitScript(({ key, value }) => localStorage.setItem(key,value),{key:storageKey,value:JSON.stringify(actor)});
  await page.goto("/dashboard");
  const work=page.getByRole("region",{name:"Work queues"});
  const holds=work.getByRole("link",{name:/Customer holds/});
  await expect(holds).toContainText("0 open");
  await expect(work).not.toContainText("Table reservations");
  await holds.click();
  await page.getByLabel("Hold number").fill("HOLD-73");
  await page.getByLabel("Customer reference").fill("C-440");
  await page.getByLabel("Product or SKU").fill("TOTE-1");
  await page.getByRole("button",{name:/Canvas tote/}).click();
  await page.getByLabel("Units",{exact:true}).fill("3");
  await expect(page.getByLabel("Price per unit (KES)")).toHaveValue("540.25");
  await page.getByLabel("Collect by").fill("2025-06-14");
  await page.getByRole("button",{name:"Save record"}).click();
  await expect(page.getByText("Overdue")).toBeVisible();
  await page.goto("/dashboard");
  await expect(holds).toContainText("1 open");
  await work.screenshot({path:info.outputPath("retail-work.png")});
  await holds.click();
  await expect(page).toHaveURL(/module=customer-holds&view=attention$/);
  const record=page.locator(".industry-record");
  await expect(record).toContainText("1,620.75");
  await expect(record).toContainText("Canvas tote");
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
  await page.locator(".industry-page").screenshot({path:info.outputPath("hold.png")});
  await record.getByRole("button",{name:"Mark as collected"}).click();
  await page.getByLabel("Sale receipt reference").fill("RCPT-73");
  await record.getByRole("button",{name:"Confirm",exact:true}).click();
  await expect(page.getByText("No open work.")).toBeVisible();
  await page.goto("/dashboard");
  await expect(holds).toContainText("0 open");
});
