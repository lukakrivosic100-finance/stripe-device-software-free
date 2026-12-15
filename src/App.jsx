import { useEffect, useMemo, useState } from 'react';
import { apiRequest, ownerLogin } from './api.js';
import { Activity, BarChart3, Boxes, Building2, ChevronDown, CircleHelp, CreditCard, LayoutDashboard, Plus, Search, Settings, ShieldCheck, ShoppingBag, ShoppingCart, Smartphone, Store, Users, Wifi } from 'lucide-react';

const seed = [
  { id: 1, name: 'Flat White', category: 'Drinks', price: 3.40, stock: 42 },
  { id: 2, name: 'Cappuccino', category: 'Drinks', price: 3.60, stock: 36 },
  { id: 3, name: 'Americano', category: 'Drinks', price: 2.90, stock: 50 },
  { id: 4, name: 'Chocolate Muffin', category: 'Bakery', price: 2.75, stock: 18 },
  { id: 5, name: 'Butter Croissant', category: 'Bakery', price: 2.50, stock: 24 },
  { id: 6, name: 'Still Water', category: 'Drinks', price: 1.60, stock: 60 }
];
const cash = n => new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP' }).format(n);

export default function App() {
  const [page, setPage] = useState('Overview');
  const [products, setProducts] = useState([]);
  const [archivedProducts, setArchivedProducts] = useState([]);
  const [showArchived, setShowArchived] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [sales, setSales] = useState([]);
  const [token, setToken] = useState(() => localStorage.getItem('freepos_token') || '');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [loginBusy, setLoginBusy] = useState(false);
  const [dataReady, setDataReady] = useState(false);
  const [paymentLink, setPaymentLink] = useState('');
  const [stripeChoiceOpen, setStripeChoiceOpen] = useState(false);
  const [stripeMode, setStripeMode] = useState('test');
  const [modeSaving, setModeSaving] = useState(false);
  useEffect(() => {
    if (!token) return;
    let active = true;
    (async () => {
      try {
        let result = await apiRequest('/products');
        const archivedResult = await apiRequest('/products/archived');
        const salesResult = await apiRequest('/sales');
        const modeResult = await apiRequest('/settings/stripe-mode');
        if (!active) return;
        setProducts((result.products || []).map(p => ({ id:p.id, name:p.name, category:p.category, price:p.price_pence/100, stock:p.stock })));
        setArchivedProducts((archivedResult.products || []).map(p => ({ id:p.id, name:p.name, category:p.category, price:p.price_pence/100, stock:p.stock })));
        setSales((salesResult.sales || []).map(s => ({ id:s.id, date:s.occurred_at, paymentMethod:s.payment_method === 'cash' ? 'Cash' : 'Card', status:s.status, total:s.total_pence/100, items:s.items || [] })));
        setStripeMode(modeResult.mode || 'test');
        setDataReady(true);
        setMessage('Connected · Products and sales sync through Cloudflare D1');
        const query = new URLSearchParams(window.location.search);
        if (query.get('payment') === 'success' && query.get('session_id')) {
          try {
            const verified = await apiRequest('/verify-session?session_id=' + encodeURIComponent(query.get('session_id')));
            if (verified.payment_status === 'paid') {
              const latest = await apiRequest('/sales');
              if (active) setSales((latest.sales || []).map(s => ({ id:s.id, date:s.occurred_at, paymentMethod:s.payment_method === 'cash' ? 'Cash' : 'Card', status:s.status, total:s.total_pence/100, items:s.items || [] })));
              if (active) setMessage('Stripe payment confirmed and saved to sales');
            } else if (active) setMessage('Stripe has not confirmed this payment yet');
          } catch (error) { if (active) setMessage(error.message); }
          finally { window.history.replaceState({}, document.title, window.location.pathname); }
        } else if (query.get('payment') === 'cancelled') {
          setMessage('Card payment cancelled · No sale recorded');
          window.history.replaceState({}, document.title, window.location.pathname);
        }
      } catch (error) {
        if (!active) return;
        if (error.message.toLowerCase().includes('sign in')) { localStorage.removeItem('freepos_token'); setToken(''); }
        setMessage(error.message);
      }
    })();
    return () => { active = false; };
  }, [token]);
  const [cart, setCart] = useState([]);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('All');
  const [modal, setModal] = useState(false);
  const [name, setName] = useState('');
  const [category, setCategory] = useState('General');
  const [price, setPrice] = useState('');
  const [stock, setStock] = useState('0');
  const [message, setMessage] = useState('Sign in to connect to Cloudflare D1');
  useEffect(() => {
    window.freeposTapToPayStatus = message => setMessage(message);
    window.freeposTapToPayResult = async result => {
      if (!result || !result.success) {
        setMessage(result?.message || 'Tap to Pay payment failed or was cancelled.');
        return;
      }
      setCart([]);
      if (!result.recorded) {
        setMessage(result.message || 'Stripe approved the payment. Do not charge again; check Sales and your Stripe Dashboard.');
        return;
      }
      setMessage(result.message || 'Payment approved by Stripe. Updating sales and stock…');
      try {
        const [salesResult, productsResult] = await Promise.all([
          apiRequest('/sales'),
          apiRequest('/products')
        ]);
        setSales((salesResult.sales || []).map(s => ({
          id:s.id, date:s.occurred_at,
          paymentMethod:s.payment_method === 'cash' ? 'Cash' : 'Card',
          status:s.status, total:s.total_pence/100, items:s.items || []
        })));
        setProducts((productsResult.products || []).map(p => ({
          id:p.id, name:p.name, category:p.category,
          price:p.price_pence/100, stock:p.stock
        })));
        setMessage('Tap to Pay approved · Sale and stock updated from Stripe confirmation');
      } catch (error) {
        setMessage('Payment approved by Stripe. Refresh sales to confirm the recorded sale.');
      }
    };
    return () => {
      delete window.freeposTapToPayStatus;
      delete window.freeposTapToPayResult;
    };
  }, []);
  const categories = ['All', ...new Set(products.map(p => p.category))];
  const shown = useMemo(() => products.filter(p => (filter === 'All' || p.category === filter) && p.name.toLowerCase().includes(search.toLowerCase())), [products, filter, search]);
  const total = cart.reduce((s, p) => s + p.price * p.qty, 0);
  const links = [['Overview', LayoutDashboard], ['Point of sale', ShoppingCart], ['Products', Boxes], ['Sales', BarChart3], ['Devices', CreditCard], ['Settings', Settings]];
  const add = p => setCart(old => old.some(x => x.id === p.id) ? old.map(x => x.id === p.id ? { ...x, qty: x.qty + 1 } : x) : [...old, { ...p, qty: 1 }]);
  async function saveProduct(e) {
    e.preventDefault();
    if (!name.trim() || !category.trim() || !Number.isFinite(Number(price)) || Number(price) <= 0 || !Number.isInteger(Number(stock)) || Number(stock) < 0 || !dataReady) return;
    const product = { id:editingProduct ? String(editingProduct.id) : crypto.randomUUID(), name:name.trim(), category:category.trim(), price:Number(price), stock:Number(stock) };
    try {
      await apiRequest('/products', { method:'POST', body:{ id:product.id, name:product.name, category:product.category, price_pence:Math.round(product.price*100), stock:product.stock } });
      setProducts(old => editingProduct ? old.map(p=>String(p.id)===product.id?product:p) : [...old,product]);
      setArchivedProducts(old=>old.filter(p=>String(p.id)!==product.id));
      setName(''); setCategory('General'); setPrice(''); setStock('0'); setEditingProduct(null); setModal(false); setMessage(editingProduct?'Product updated':'Product added');
    } catch(error) { setMessage(error.message); }
  }
  function openEditProduct(product) { setEditingProduct(product); setName(product.name); setCategory(product.category || 'General'); setPrice(String(product.price)); setStock(String(product.stock)); setModal(true); }
  async function archiveProduct(product) {
    if (!window.confirm('Archive '+product.name+'? It will disappear from the POS, but past sales will be kept. You can restore it later.')) return;
    try { await apiRequest('/products/archive',{method:'POST',body:{id:String(product.id)}}); setProducts(old=>old.filter(p=>String(p.id)!==String(product.id))); setArchivedProducts(old=>[...old,product]); setMessage(product.name+' archived · past sales preserved'); }
    catch(error) { setMessage(error.message); }
  }
  async function restoreProduct(product) {
    try { await apiRequest('/products/restore',{method:'POST',body:{id:String(product.id)}}); setArchivedProducts(old=>old.filter(p=>String(p.id)!==String(product.id))); setProducts(old=>[...old,product]); setMessage(product.name+' restored to products and POS'); }
    catch(error) { setMessage(error.message); }
  }
  async function completeCashSale() {
    if (!cart.length || !dataReady) return;
    try {
      const result = await apiRequest('/sales/cash', { method:'POST', body:{ items:cart.map(p=>({id:String(p.id),quantity:p.qty})) } });
      const saved = result.sale;
      const sale = { id:saved.id, date:saved.occurred_at, paymentMethod:'Cash', status:'Paid', total:saved.total_pence/100, items:saved.items || [] };
      setSales(old=>[sale,...old]);
      setProducts(old=>old.map(p=>{const sold=cart.find(i=>String(i.id)===String(p.id));return sold?{...p,stock:Math.max(0,p.stock-sold.qty)}:p;}));
      setCart([]); setMessage('Cash sale saved to Cloudflare D1 · '+cash(sale.total));
    } catch(error) { setMessage(error.message); }
  }
  async function payByCard() {
    if (!cart.length) return;
    try {
      setMessage(`Creating Stripe ${stripeMode === 'live' ? 'Live' : 'Test'} checkout…`);
      const result = await apiRequest('/checkout-session', { method:'POST', body:{items:cart.map(p=>({id:String(p.id),name:p.name,price_pence:Math.round(p.price*100),quantity:p.qty})),return_url:window.location.origin+window.location.pathname} });
      window.location.assign(result.url);
    } catch(error) { setMessage(error.message); }
  }
  async function createPaymentLink() {
    if (!cart.length) return;
    try {
      const result = await apiRequest('/payment-link', { method:'POST', body:{items:cart.map(p=>({id:String(p.id),name:p.name,price_pence:Math.round(p.price*100),quantity:p.qty}))} });
      setPaymentLink(result.url); setMessage('Stripe payment link created');
    } catch(error) { setMessage(error.message); }
  }
  async function saveStripeMode(nextMode) {
    setModeSaving(true);
    try {
      const result = await apiRequest('/settings/stripe-mode', { method:'POST', body:{ mode:nextMode } });
      setStripeMode(result.mode);
      setMessage(result.mode === 'live' ? 'Stripe Live mode selected · Real payments may be taken' : 'Stripe Test mode selected · No real card charges');
    } catch(error) { setMessage(error.message); }
    finally { setModeSaving(false); }
  }
  async function signIn(e) {
    e.preventDefault(); setLoginBusy(true); setLoginError('');
    try {
      const result = await ownerLogin(loginPassword);
      localStorage.setItem('freepos_token',result.token); setToken(result.token); setLoginPassword('');
    } catch(error) { setLoginError(error.message); }
    finally { setLoginBusy(false); }
  }
  if (!token) return <div className="login-shell"><form className="login-card" onSubmit={signIn}><div className="login-brand"><ShoppingBag size={22}/> freepos<span>.</span></div><h1>Owner sign in</h1><p>Sign in to access your private FreePOS workspace and Cloudflare database.</p><label>Owner password<input type="password" autoComplete="current-password" value={loginPassword} onChange={e=>setLoginPassword(e.target.value)} required placeholder="Enter your owner password"/></label>{loginError && <div className="login-error">{loginError}</div>}<button className="primary" disabled={loginBusy}>{loginBusy?'Signing in…':'Sign in securely'}</button><small>Your password is checked by Cloudflare and is not stored in the website.</small></form></div>;
  return <div className="shell">
    <aside className="sidebar"><div className="logo"><span><ShoppingBag size={20}/></span><div>freepos<span>.</span><small>PRIVATE POS</small></div></div>
      <div className="workspace"><b>B</b><div><strong>My workspace</strong><small>Private account</small></div><ChevronDown size={15}/></div>
      <label className="nav-caption">WORKSPACE</label>{links.map(([label, Icon]) => <button key={label} className={'nav-link '+(page===label?'active':'')} onClick={()=>setPage(label)}><Icon size={17}/>{label}</button>)}
      <div className="sidebar-foot"><div className="help"><CircleHelp size={18}/><b>Need a hand?</b><p>Setup guides and help for your business.</p></div><div className="user"><b>YB</b><div><strong>Owner account</strong><small>Private access</small></div></div></div>
    </aside>
    <main className="main"><header><div>Workspace <span>/</span> <b>{page}</b></div><div className="top-right"><i/> Cloudflare connected <button className="plain" onClick={()=>{localStorage.removeItem('freepos_token');setToken('');setDataReady(false);}}>Log out</button><b className="avatar">YB</b></div></header>
      <div className="content">
        {page === 'Overview' && <><div className="heading"><div><small>YOUR BUSINESS</small><h1>Good afternoon</h1><p>Here’s what’s happening with your business today.</p></div><button className="primary" onClick={()=>setPage('Point of sale')}><ShoppingCart size={16}/> Open point of sale</button></div>
          <div className="banner"><ShieldCheck size={23}/><div><b>Your workspace is ready to explore</b><p>Your products and sales sync through your private Cloudflare database.</p></div><button onClick={()=>setPage('Settings')}>Set up workspace →</button></div>
          <div className="stats">{[['Recorded sales',cash(sales.reduce((sum,sale)=>sum+sale.total,0)),'Saved in Cloudflare D1'],['Transactions',sales.length,'Synced transactions'],['Products',products.length,'In your catalogue'],['Payment methods','Cash + card','Stripe Sandbox']].map(x=><section className="card stat" key={x[0]}><span>{x[0]}</span><strong>{x[1]}</strong><small>{x[2]}</small></section>)}</div>
          <div className="columns"><section className="card panel"><div className="panel-title"><div><h2>Sales overview</h2><p>Weekly performance preview</p></div><span>This week⌄</span></div><div className="bars">{[42,65,51,78,58,90,72].map((v,i)=><div key={i}><i style={{height:v+'%'}}/><small>{['M','T','W','T','F','S','S'][i]}</small></div>)}</div></section><section className="card panel"><h2>Recent activity</h2><p>Latest workspace events</p>{['Card payment · Register 01','Product added · Bakery','Card payment · Register 02','Stock updated · Drinks'].map((x,i)=><div className="activity" key={x}><span><Activity size={15}/></span><div><b>{x}</b><small>{['Just now','24 min ago','42 min ago','1 hour ago'][i]}</small></div></div>)}</section></div>
        </>}
        {page === 'Point of sale' && <><div className="heading"><div><small>CHECKOUT</small><h1>Point of sale</h1><p>Add products to a basket and record cash payments.</p></div><span className="demo">● Cloudflare D1 · {stripeMode === 'live' ? 'Stripe Live' : 'Stripe Test'}</span></div><div className="pos"><section className="card catalogue"><div className="panel-title"><div><h2>Products</h2><p>Select an item to add it to the basket</p></div><div className="search"><Search size={15}/><input placeholder="Search products" value={search} onChange={e=>setSearch(e.target.value)}/></div></div><div className="filters">{categories.map(c=><button className={filter===c?'chosen':''} onClick={()=>setFilter(c)} key={c}>{c}</button>)}</div><div className="product-grid">{shown.map(p=><button className="product" onClick={()=>add(p)} key={p.id}><span><ShoppingBag size={23}/></span><b>{p.name}</b><small>{p.category}</small><strong>{cash(p.price)}</strong></button>)}</div></section><section className="card basket"><div className="panel-title"><div><h2>Current order</h2><p>{cart.reduce((s,p)=>s+p.qty,0)} items</p></div><button className="plain" onClick={()=>setCart([])}>Clear</button></div>{!cart.length?<div className="empty"><ShoppingCart size={28}/><b>Your basket is empty</b><small>Add products to get started</small></div>:cart.map(p=><div className="basket-line" key={p.id}><div><b>{p.name}</b><small>{cash(p.price)} each</small></div><button onClick={()=>setCart(old=>old.flatMap(x=>x.id===p.id?(x.qty>1?[{...x,qty:x.qty-1}]:[]):x))}>−</button><span>{p.qty}</span><button onClick={()=>add(p)}>+</button><strong>{cash(p.qty*p.price)}</strong></div>)}<div className="total"><span>Total</span><b>{cash(total)}</b></div><button className="charge" disabled={!cart.length || !dataReady} onClick={completeCashSale}>Record cash sale · {cash(total)}</button><small className="safe">Records cash received; does not charge a card</small><button className="charge" disabled={!cart.length} onClick={()=>setStripeChoiceOpen(true)}>Stripe · Choose payment method</button>{paymentLink && <div className="generated-link"><b>Payment link ready</b><a href={paymentLink} target="_blank" rel="noreferrer">{paymentLink}</a><button className="plain" onClick={()=>navigator.clipboard.writeText(paymentLink)}>Copy link</button></div>}</section></div></>}
        {page === 'Products' && <><div className="heading"><div><small>CATALOGUE</small><h1>Products</h1><p>Edit product details, manage stock, and archive products without losing old sales.</p></div><button className="primary" onClick={()=>{setEditingProduct(null);setName('');setCategory('General');setPrice('');setStock('0');setModal(true);}}><Plus size={16}/> Add product</button></div><section className="card table"><div className="table-top"><div className="search"><Search size={15}/><input placeholder="Search products" value={search} onChange={e=>setSearch(e.target.value)}/></div><div><button className="plain" onClick={()=>setShowArchived(false)}>Active ({products.length})</button><button className="plain" onClick={()=>setShowArchived(true)}>Archived ({archivedProducts.length})</button></div></div><table><thead><tr><th>PRODUCT</th><th>CATEGORY</th><th>PRICE</th><th>STOCK</th><th>STATUS</th><th>ACTIONS</th></tr></thead><tbody>{(showArchived?archivedProducts:products).filter(p=>p.name.toLowerCase().includes(search.toLowerCase())).map(p=><tr key={p.id}><td><b>{p.name}</b></td><td>{p.category}</td><td>{cash(p.price)}</td><td>{p.stock}</td><td><span className="in-stock">● {showArchived?'Archived':p.stock?'In stock':'Out of stock'}</span></td><td>{showArchived?<button className="plain" onClick={()=>restoreProduct(p)}>Restore</button>:<><button className="plain" onClick={()=>openEditProduct(p)}>Edit</button><button className="plain" onClick={()=>archiveProduct(p)}>Archive</button></>}</td></tr>)}</tbody></table>{(showArchived?archivedProducts:products).length===0&&<p className="safe">{showArchived?'No archived products yet.':'No products yet. Add your first product.'}</p>}</section></>}
        {page === 'Devices' && <><div className="heading"><div><small>PAYMENT HARDWARE</small><h1>Devices</h1><p>Connect supported Stripe Terminal readers.</p></div></div><div className="device-grid">{[[Wifi,'Wi-Fi smart readers','Compatible smart readers such as Stripe Reader S700.'],[Smartphone,'Bluetooth readers','Compatible Bluetooth readers paired to a supported mobile device.'],[CreditCard,'Built-in POS devices','Supported smart devices that can run an approved Terminal app.']].map(([Icon,t,d])=><section className="card device" key={t}><Icon size={24}/><h2>{t}</h2><p>{d}</p><small>Integration planned</small></section>)}</div><div className="notice">Reader compatibility depends on the exact model, country and Stripe Terminal integration. This preview does not connect to hardware.</div></>}
        {page === 'Settings' && <><div className="heading"><div><small>PREFERENCES</small><h1>Settings</h1><p>Configure your business workspace.</p></div></div><div className="columns"><section className="card panel"><h2>Business profile</h2><p>Business details, currency and tax preferences.</p><div className="setting"><Building2/> Business details <span>Not set up</span></div><div className="setting"><CreditCard/> Stripe account <span>Keys configured</span></div><div className="setting"><Users/> Team access <span>Coming next</span></div><div className="setting"><b>Stripe payment mode</b><select value={stripeMode} disabled={modeSaving} onChange={e=>saveStripeMode(e.target.value)}><option value="test">Test mode (no real charges)</option><option value="live">Live mode (real payments)</option></select></div><p className="safe">Live mode can take real payments and Stripe fees may apply. Switch back to Test before practising.</p></section><section className="card panel"><h2>Private POS</h2><div className="free">Private <small>owner use</small></div><p>Your own Stripe account processes payments. Stripe processing and hardware charges are separate.</p></section></div></>}
        {page === 'Sales' && <><div className="heading"><div><small>TRANSACTION HISTORY</small><h1>Sales</h1><p>Sales recorded in Cloudflare D1.</p></div><strong>{cash(sales.reduce((sum,sale)=>sum+sale.total,0))}</strong></div><section className="card table"><table><thead><tr><th>DATE</th><th>SALE</th><th>ITEMS</th><th>PAYMENT</th><th>STATUS</th><th>TOTAL</th></tr></thead><tbody>{sales.length ? sales.map(sale=><tr key={sale.id}><td>{new Date(sale.date).toLocaleString('en-GB')}</td><td><b>{sale.id}</b></td><td>{sale.items.reduce((sum,item)=>sum+item.qty,0)}</td><td>{sale.paymentMethod}</td><td><span className="in-stock">● {sale.status}</span></td><td><b>{cash(sale.total)}</b></td></tr>) : <tr><td colSpan="6">No sales recorded yet. Cash sales will appear here.</td></tr>}</tbody></table></section><p className="safe">Sales are stored in your Cloudflare D1 database.</p></>}
        {!['Overview','Point of sale','Products','Sales','Devices','Settings'].includes(page) && <section className="card placeholder"><h2>{page}</h2><p>This workspace feature is planned for a later build.</p></section>}
      </div><footer><span>freepos. · Private point of sale</span><span>{message}</span><span>{stripeMode === 'live' ? 'Live mode · Real payments may be taken' : 'Test mode · No real charges'}</span></footer>
    </main>
    {stripeChoiceOpen && <div className="overlay" onClick={()=>setStripeChoiceOpen(false)}><div className="dialog" onClick={e=>e.stopPropagation()}><h2>Choose a Stripe payment method</h2><p>Choose how the customer will pay for this basket. Current mode: <b>{stripeMode === 'live' ? 'Live' : 'Test'}</b>.</p><button className="primary" disabled={!cart.length} onClick={()=>{setStripeChoiceOpen(false);createPaymentLink();}}>Payment link <small>Secure Stripe checkout link</small></button><button type="button" className="plain" disabled={!cart.length} onClick={()=>{if(!cart.length){setMessage("Add an item to the basket first.");return;}setMessage("Checking NFC and starting Stripe Tap to Pay…");if(window.FreePOSNative?.startTapToPay){try{window.FreePOSNative.startTapToPay(JSON.stringify(cart.map(p=>({id:String(p.id),quantity:p.qty}))),localStorage.getItem("freepos_token")||"");setStripeChoiceOpen(false);}catch(error){setMessage("Could not start Tap to Pay: "+(error?.message||"Android connection error"));}}else{setMessage("Tap to Pay is only available inside the installed FreePOS Android app, not in Chrome.");}}}>Tap to Pay on Android <small>Accept contactless cards and wallets on this phone</small></button><button type="button" disabled className="plain">Stripe card machine <small>Setup required · reader connection not ready</small></button><button type="button" onClick={()=>setStripeChoiceOpen(false)}>Cancel</button></div></div>}
    {modal && <div className="overlay" onClick={()=>{setModal(false);setEditingProduct(null);}}><form className="dialog" onSubmit={saveProduct} onClick={e=>e.stopPropagation()}><h2>{editingProduct?'Edit product':'Add a product'}</h2><label>Product name<input value={name} onChange={e=>setName(e.target.value)} required placeholder="e.g. Latte"/></label><label>Category<input value={category} onChange={e=>setCategory(e.target.value)} required placeholder="e.g. Drinks"/></label><label>Price (£)<input type="number" min="0.01" step="0.01" value={price} onChange={e=>setPrice(e.target.value)} required placeholder="3.50"/></label><label>Stock quantity<input type="number" min="0" step="1" value={stock} onChange={e=>setStock(e.target.value)} required/></label><div><button type="button" onClick={()=>{setModal(false);setEditingProduct(null);}}>Cancel</button><button className="primary">{editingProduct?'Save changes':'Add product'}</button></div></form></div>}
  </div>;
}
