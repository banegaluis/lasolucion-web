const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox']});
 try {
 const page=await browser.newPage({viewport:{width:390,height:844}});
 const errores=[];page.on('pageerror',e=>errores.push(e.message));
 await page.addInitScript(()=>{
  const a='11111111-1111-4111-8111-111111111111',b='22222222-2222-4222-8222-222222222222';
  const clientes=[{id:a,nombre_completo:'Cliente sintético A',activo:true,direcciones_clientes:[]},{id:b,nombre_completo:'Cliente sintético B',activo:true,direcciones_clientes:[]}];
  const tablas={clientes,ordenes:[{id:'o',cliente_id:a,numero_orden:1,titulo:'Trabajo A',estado:'pendiente',fecha_programada:'2030-01-01'}],presupuestos:[{id:'p',cliente_id:a,numero_presupuesto:1,total:100,estado:'borrador',created_at:'2026-12-05'}],caja_movimientos:[{id:'d',cliente_id:a,tipo:'por_cobrar',monto:100,descripcion:'Deuda A',fecha:'2026-12-05'},{id:'c',cliente_id:a,tipo:'cobro',monto:30,deuda_id:'d',descripcion:'Pago parcial A',fecha:'2026-12-05'}]};
  window.AuthSupabaseService={verificarSesionOperativa:async()=>({ok:true,perfil:{id:a,rol:'admin'}})};
  window.ClientesSupabaseService={listarClientes:async()=>({ok:true,data:clientes})};
  window.LaSolucionSupabase={getClient:async()=>({from(t){let f=null;const q={select:()=>q,order:()=>q,range:()=>q,eq(k,v){f=[k,v];return q},then(resolve){resolve({data:tablas[t].filter(x=>!f||x[f[0]]===f[1])});}};return q;},rpc:async(n,p)=>{window.ultimaSolicitud={n,p};return {data:p.p_id};}})};
  window.tienePermiso=()=>true;window.obtenerUsuarioActual=()=>({id:'sintetico'});window.print=()=>window.impreso=true;
 });
 await page.route('**/*',async route=>{
  const u=new URL(route.request().url());if(u.hostname!=='crm.test')return route.abort();
  const file=path.join(process.cwd(),u.pathname);if(!fs.existsSync(file))return route.fulfill({status:404,body:''});
  let body=fs.readFileSync(file);if(file.endsWith('.html')){
   let html=body.toString().replace(/<script\b[^>]*>[\s\S]*?<\/script>/g,'');
   const scripts=file.endsWith('clientes.html')?['services/carpetaClienteService.js','carpetaCliente.js','clientes.js']:['services/presupuestosClienteService.js','presupuestos.js'];
   body=Buffer.from(html.replace('</body>',scripts.map(s=>`<script src="js/${s}"></script>`).join('')+'</body>'));
  }
  return route.fulfill({body,contentType:file.endsWith('.html')?'text/html':file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':'application/octet-stream'});
 });
 await page.goto('https://crm.test/crm/clientes.html');
 await page.getByText('Deuda A',{exact:false}).waitFor();
 assert.match(await page.locator('.cliente-carpeta').innerText(),/70,00/);
 for(const t of ['Presupuestos','Trabajos','Cobros recibidos','Saldos pendientes'])assert.ok((await page.locator('.cliente-carpeta').innerText()).includes(t));
 await page.locator('[data-action="ver-cliente"][data-client-id="22222222-2222-4222-8222-222222222222"]').click();
 await page.waitForFunction(()=>document.querySelector('.cliente-carpeta')?.textContent.includes('Sin registros vinculados'));
 assert.ok(!(await page.locator('.cliente-carpeta').innerText()).includes('Deuda A'));
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth));
 await page.goto('https://crm.test/crm/presupuestos.html');
 await page.locator('#guardarCrm:not([disabled])').waitFor();
 await page.locator('#clienteCrm').selectOption('11111111-1111-4111-8111-111111111111');
 await page.locator('#cliente').fill('Cliente sintético A');await page.locator('#alcance').fill('Trabajo sintético');
 await page.locator('.descripcion').fill('Material');await page.locator('.precio').fill('100');
 await page.locator('#guardarBorrador').click();assert.ok((await page.locator('#estado').innerText()).includes('navegador'));
 page.on('dialog',d=>d.accept());await page.locator('#guardarCrm').click();
 await page.waitForFunction(()=>document.querySelector('#estado').textContent.includes('guardado en CRM'));
 const req=await page.evaluate(()=>window.ultimaSolicitud);assert.equal(req.p.p_cliente,'11111111-1111-4111-8111-111111111111');assert.equal(req.p.p_documento.items[0].precio,100);
 await page.locator('button[type="submit"]').click();assert.ok(await page.evaluate(()=>window.impreso));
 assert.deepEqual(errores,[]);console.log('UI Chromium móvil: ficha, aislamiento, saldo parcial, presupuesto, borrador y PDF: PASÓ. Servicios sintéticos; no Safari físico.');
 } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exit(1)});
