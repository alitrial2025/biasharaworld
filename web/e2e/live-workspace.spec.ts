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
test('real sign-in, product creation and sign-out',async({page})=>{
 await page.goto('/login');await page.getByLabel('Email address').fill(email);await page.getByLabel('Password',{exact:true}).fill(password);await page.getByRole('button',{name:'Continue to workspace'}).click();await expect(page.locator('.workspace-main h1')).toContainText('Browser',{timeout:20000});
 await page.goto('/dashboard/inventory');await page.getByRole('button',{name:'Add product',exact:true}).click();const dialog=page.getByRole('dialog');await dialog.getByLabel('Product name').fill('Actual inventory');await dialog.getByLabel('Pack size').fill('1 unit');await dialog.getByLabel('Selling price (KES)').fill('100');await dialog.getByLabel('Cost price (KES)').fill('60');await dialog.getByLabel('Stock quantity').fill('5');await dialog.getByRole('button',{name:'Add product',exact:true}).click();await expect(dialog).not.toBeVisible({timeout:20000});await expect(page.locator('tbody')).toContainText('Actual inventory');
 await page.reload();await expect(page.locator('tbody')).toContainText('5 units');
 await page.getByRole('button',{name:'Sign out',exact:true}).click();await expect(page).toHaveURL(/login/);await page.goto('/dashboard');await expect(page).toHaveURL(/login/);
});
test('unauthenticated workspace and customer portal stay private',async({page})=>{
 await page.goto('/dashboard');await expect(page).toHaveURL(/login/);
 await page.goto('/portal/6');await expect(page.locator('main [role="alert"]')).toContainText('Sign in');await expect(page.getByText('Mary Wambui')).toHaveCount(0);
});
