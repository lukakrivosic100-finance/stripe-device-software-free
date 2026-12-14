import { useEffect, useMemo, useState } from 'react';
import { getLocalData, setLocalData } from './storage.js';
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
  const [products, setProducts] = useState(seed);
  const [sales, setSales] = useState([]);
  const [salesReady, setSalesReady] = useState(false);
  const [storageReady, setStorageReady] = useState(false);
  useEffect(() => {
    let active = true;
    getLocalData('products').then(saved => {
      if (!active) return;
      if (Array.isArray(saved)) setProducts(saved);
      setStorageReady(true);
    }).catch(() => { if (active) setStorageReady(true); });
    return () => { active = false; };
  }, []);
  useEffect(() => {
    if (storageReady) setLocalData('products', products).catch(() => setMessage('Could not save products in this browser'));
  }, [products, storageReady]);
  useEffect(() => {
    let active = true;
    getLocalData('sales').then(saved => {
      if (!active) return;
      if (Array.isArray(saved)) setSales(saved);
      setSalesReady(true);
    }).catch(() => { if (active) setSalesReady(true); });
    return () => { active = false; };
  }, []);
  useEffect(() => {
    if (salesReady) setLocalData('sales', sales).catch(() => setMessage('Could not save sales in this browser'));
  }, [sales, salesReady]);
  const [cart, setCart] = useState([]);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('All');
  const [modal, setModal] = useState(false);
  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  const [message, setMessage] = useState('Saved on this device · No live payments');
  const categories = ['All', ...new Set(products.map(p => p.category))];
  const shown = useMemo(() => products.filter(p => (filter === 'All' || p.category === filter) && p.name.toLowerCase().includes(search.toLowerCase())), [products, filter, search]);
  const total = cart.reduce((s, p) => s + p.price * p.qty, 0);
  const links = [['Overview', LayoutDashboard], ['Point of sale', ShoppingCart], ['Products', Boxes], ['Sales', BarChart3], ['Devices', CreditCard], ['Settings', Settings]];
  const add = p => setCart(old => old.some(x => x.id === p.id) ? old.map(x => x.id === p.id ? { ...x, qty: x.qty + 1 } : x) : [...old, { ...p, qty: 1 }]);
  function saveProduct(e) { e.preventDefault(); if (!name.trim() || Number(price) <= 0) return; setProducts(p => [...p, { id: Date.now(), name: name.trim(), category: 'New items', price: Number(price), stock: 0 }]); setName(''); setPrice(''); setModal(false); setMessage('Product added and saved on this device'); }
  async function completeCashSale() {
    if (!cart.length || !salesReady) return;
    const sale = { id: 'sale-' + Date.now(), date: new Date().toISOString(), paymentMethod: 'Cash', status: 'Paid', total: Number(total.toFixed(2)), items: cart.map(({id,name,price,qty}) => ({id,name,price,qty})) };
    const nextSales = [sale, ...sales];
    try {
      await setLocalData('sales', nextSales);
      setSales(nextSales);
      setProducts(current => current.map(product => {
        const sold = cart.find(item => item.id === product.id);
        return sold ? {...product, stock: Math.max(0, product.stock - sold.qty)} : product;
      }));
      setCart([]);
      setMessage('Cash sale ' + sale.id + ' recorded · ' + cash(sale.total));
    } catch {
      setMessage('Sale could not be saved. Please try again.');
    }
  }
  return <div className="shell">
    <aside className="sidebar"><div className="logo"><span><ShoppingBag size={20}/></span><div>freepos<span>.</span><small>PRIVATE POS</small></div></div>
      <div className="workspace"><b>B</b><div><strong>My workspace</strong><small>Private account</small></div><ChevronDown size={15}/></div>
      <label className="nav-caption">WORKSPACE</label>{links.map(([label, Icon]) => <button key={label} className={'nav-link '+(page===label?'active':'')} onClick={()=>setPage(label)}><Icon size={17}/>{label}</button>)}
      <div className="sidebar-foot"><div className="help"><CircleHelp size={18}/><b>Need a hand?</b><p>Setup guides and help for your business.</p></div><div className="user"><b>YB</b><div><strong>Owner account</strong><small>Private access</small></div></div></div>
    </aside>
    <main className="main"><header><div>Workspace <span>/</span> <b>{page}</b></div><div className="top-right"><i/> Demo mode <b className="avatar">YB</b></div></header>
      <div className="content">
        {page === 'Overview' && <><div className="heading"><div><small>YOUR BUSINESS</small><h1>Good afternoon</h1><p>Here’s what’s happening with your business today.</p></div><button className="primary" onClick={()=>setPage('Point of sale')}><ShoppingCart size={16}/> Open point of sale</button></div>
          <div className="banner"><ShieldCheck size={23}/><div><b>Your workspace is ready to explore</b><p>Your products are saved in this browser. Stripe Sandbox payments are not connected yet.</p></div><button onClick={()=>setPage('Settings')}>Set up workspace →</button></div>
          <div className="stats">{[['Recorded sales',cash(sales.reduce((sum,sale)=>sum+sale.total,0)),'Saved cash sales'],['Transactions',sales.length,'Recorded on this device'],['Products',products.length,'In your catalogue'],['Payment methods','Cash','Card integration coming next']].map(x=><section className="card stat" key={x[0]}><span>{x[0]}</span><strong>{x[1]}</strong><small>{x[2]}</small></section>)}</div>
          <div className="columns"><section className="card panel"><div className="panel-title"><div><h2>Sales overview</h2><p>Weekly performance preview</p></div><span>This week⌄</span></div><div className="bars">{[42,65,51,78,58,90,72].map((v,i)=><div key={i}><i style={{height:v+'%'}}/><small>{['M','T','W','T','F','S','S'][i]}</small></div>)}</div></section><section className="card panel"><h2>Recent activity</h2><p>Latest workspace events</p>{['Card payment · Register 01','Product added · Bakery','Card payment · Register 02','Stock updated · Drinks'].map((x,i)=><div className="activity" key={x}><span><Activity size={15}/></span><div><b>{x}</b><small>{['Just now','24 min ago','42 min ago','1 hour ago'][i]}</small></div></div>)}</section></div>
        </>}
        {page === 'Point of sale' && <><div className="heading"><div><small>CHECKOUT</small><h1>Point of sale</h1><p>Add products to a basket and record cash payments.</p></div><span className="demo">● Demo only · No real payments</span></div><div className="pos"><section className="card catalogue"><div className="panel-title"><div><h2>Products</h2><p>Select an item to add it to the basket</p></div><div className="search"><Search size={15}/><input placeholder="Search products" value={search} onChange={e=>setSearch(e.target.value)}/></div></div><div className="filters">{categories.map(c=><button className={filter===c?'chosen':''} onClick={()=>setFilter(c)} key={c}>{c}</button>)}</div><div className="product-grid">{shown.map(p=><button className="product" onClick={()=>add(p)} key={p.id}><span><ShoppingBag size={23}/></span><b>{p.name}</b><small>{p.category}</small><strong>{cash(p.price)}</strong></button>)}</div></section><section className="card basket"><div className="panel-title"><div><h2>Current order</h2><p>{cart.reduce((s,p)=>s+p.qty,0)} items</p></div><button className="plain" onClick={()=>setCart([])}>Clear</button></div>{!cart.length?<div className="empty"><ShoppingCart size={28}/><b>Your basket is empty</b><small>Add products to get started</small></div>:cart.map(p=><div className="basket-line" key={p.id}><div><b>{p.name}</b><small>{cash(p.price)} each</small></div><button onClick={()=>setCart(old=>old.flatMap(x=>x.id===p.id?(x.qty>1?[{...x,qty:x.qty-1}]:[]):x))}>−</button><span>{p.qty}</span><button onClick={()=>add(p)}>+</button><strong>{cash(p.qty*p.price)}</strong></div>)}<div className="total"><span>Total</span><b>{cash(total)}</b></div><button className="charge" disabled={!cart.length || !salesReady} onClick={completeCashSale}>Record cash sale · {cash(total)}</button><small className="safe">Records cash received; does not charge a card</small><button className="plain" disabled={!cart.length} onClick={()=>setMessage('Stripe Sandbox card payments are not connected yet.')}>Card payment · coming next</button></section></div></>}
        {page === 'Products' && <><div className="heading"><div><small>CATALOGUE</small><h1>Products</h1><p>Manage your products and prices.</p></div><button className="primary" onClick={()=>setModal(true)}><Plus size={16}/> Add product</button></div><section className="card table"><div className="table-top"><div className="search"><Search size={15}/><input placeholder="Search products" value={search} onChange={e=>setSearch(e.target.value)}/></div><small>{products.length} products</small></div><table><thead><tr><th>PRODUCT</th><th>CATEGORY</th><th>PRICE</th><th>STOCK</th><th>STATUS</th></tr></thead><tbody>{products.filter(p=>p.name.toLowerCase().includes(search.toLowerCase())).map(p=><tr key={p.id}><td><b>{p.name}</b></td><td>{p.category}</td><td>{cash(p.price)}</td><td>{p.stock}</td><td><span className="in-stock">● {p.stock?'In stock':'Out of stock'}</span></td></tr>)}</tbody></table></section></>}
        {page === 'Devices' && <><div className="heading"><div><small>PAYMENT HARDWARE</small><h1>Devices</h1><p>Connect supported Stripe Terminal readers.</p></div></div><div className="device-grid">{[[Wifi,'Wi-Fi smart readers','Compatible smart readers such as Stripe Reader S700.'],[Smartphone,'Bluetooth readers','Compatible Bluetooth readers paired to a supported mobile device.'],[CreditCard,'Built-in POS devices','Supported smart devices that can run an approved Terminal app.']].map(([Icon,t,d])=><section className="card device" key={t}><Icon size={24}/><h2>{t}</h2><p>{d}</p><small>Integration planned</small></section>)}</div><div className="notice">Reader compatibility depends on the exact model, country and Stripe Terminal integration. This preview does not connect to hardware.</div></>}
        {page === 'Settings' && <><div className="heading"><div><small>PREFERENCES</small><h1>Settings</h1><p>Configure your business workspace.</p></div></div><div className="columns"><section className="card panel"><h2>Business profile</h2><p>Business details, currency and tax preferences.</p><div className="setting"><Building2/> Business details <span>Not set up</span></div><div className="setting"><CreditCard/> Stripe account <span>Not connected</span></div><div className="setting"><Users/> Team access <span>Coming next</span></div></section><section className="card panel"><h2>Private POS</h2><div className="free">Private <small>owner use</small></div><p>Your own Stripe account processes payments. Stripe processing and hardware charges are separate.</p></section></div></>}
        {page === 'Sales' && <><div className="heading"><div><small>TRANSACTION HISTORY</small><h1>Sales</h1><p>Cash sales recorded in this browser.</p></div><strong>{cash(sales.reduce((sum,sale)=>sum+sale.total,0))}</strong></div><section className="card table"><table><thead><tr><th>DATE</th><th>SALE</th><th>ITEMS</th><th>PAYMENT</th><th>STATUS</th><th>TOTAL</th></tr></thead><tbody>{sales.length ? sales.map(sale=><tr key={sale.id}><td>{new Date(sale.date).toLocaleString('en-GB')}</td><td><b>{sale.id}</b></td><td>{sale.items.reduce((sum,item)=>sum+item.qty,0)}</td><td>{sale.paymentMethod}</td><td><span className="in-stock">● {sale.status}</span></td><td><b>{cash(sale.total)}</b></td></tr>) : <tr><td colSpan="6">No sales recorded yet. Cash sales will appear here.</td></tr>}</tbody></table></section><p className="safe">Cash sales are stored locally on this device. Card payments will be added after Stripe Sandbox integration.</p></>}
        {!['Overview','Point of sale','Products','Sales','Devices','Settings'].includes(page) && <section className="card placeholder"><h2>{page}</h2><p>This workspace feature is planned for a later build.</p></section>}
      </div><footer><span>freepos. · Private point of sale</span><span>{message}</span><span>Preview build · Not connected to live payments</span></footer>
    </main>
    {modal && <div className="overlay" onClick={()=>setModal(false)}><form className="dialog" onSubmit={saveProduct} onClick={e=>e.stopPropagation()}><h2>Add a product</h2><label>Product name<input value={name} onChange={e=>setName(e.target.value)} required placeholder="e.g. Latte"/></label><label>Price (£)<input type="number" min="0.01" step="0.01" value={price} onChange={e=>setPrice(e.target.value)} required placeholder="3.50"/></label><div><button type="button" onClick={()=>setModal(false)}>Cancel</button><button className="primary">Add product</button></div></form></div>}
  </div>;
}
