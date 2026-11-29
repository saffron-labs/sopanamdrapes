import { Link } from 'react-router-dom';
import { ORN, saree } from '../../data/catalog';
import { useShop } from '../../context/ShopContext';
import { inr } from '../../lib/format';
import { CloseIcon } from '../icons';
import { googleEnabled } from '../../lib/googleAuth';
import { GoogleSignIn } from './GoogleSignIn';

function OrderLine({ item }) {
  if (item.kind === 'orn') {
    const o = ORN[item.oid] || { name: 'Ornament' };
    return (
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <img src={`img/orn/${item.oid}-s.jpg`} alt="" style={{ width: 38, height: 26, objectFit: 'cover', border: '1px solid var(--line)', borderRadius: 2 }} />
        <span style={{ flex: 1 }}>{item.names?.[0] || o.name}</span>
        <span style={{ fontWeight: 600 }}>{inr(item.total)}</span>
      </div>
    );
  }
  const s = saree(item.sid) || { name: 'Saree', tone: '' };
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
      <img src={`img/${item.sid}.jpg`} alt="" style={{ width: 38, height: 48, objectFit: 'cover', border: '1px solid var(--line)', borderRadius: 2 }} />
      <div style={{ flex: 1 }}>
        <div style={{ fontWeight: 600, fontSize: 13 }}>
          {s.name}
          {s.tone ? ', ' + s.tone : ''}
        </div>
        <div style={{ fontSize: 11, color: 'var(--muted)' }}>{item.names?.length ? item.names.join(' · ') : 'Saree only'}</div>
      </div>
      <span style={{ fontWeight: 600 }}>{inr(item.total)}</span>
    </div>
  );
}

export function AccountModal() {
  const { overlay, closeOverlay, lead, orders, account, signInWithGoogle, signOut } = useShop();
  const open = overlay === 'account';
  const name = account?.name || lead?.name || 'Guest';
  const initials = name
    .split(' ')
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="modal account-modal" id="accountModal" hidden={!open} role="dialog" aria-modal="true" aria-labelledby="accountModalTitle">
      <div className="modal-box modal-drawer account-box">
        <div className="modal-head">
          <h3 id="accountModalTitle">My Account</h3>
          <button className="ibtn modal-close" type="button" aria-label="Close account" onClick={closeOverlay}>
            <CloseIcon />
          </button>
        </div>
        <div className="profile-card">
          <div className="profile-avatar">{initials}</div>
          <div className="profile-info">
            <h4 className="profile-name">{name}</h4>
            <span className="profile-phone">
              {account?.email ||
                (lead?.phone ? '+91 ' + lead.phone.replace(/(\d{5})(\d{5})/, '$1 $2') : 'Add your WhatsApp number at checkout')}
            </span>
            {account && (
              <button type="button" className="btn small" style={{ marginTop: 8 }} onClick={signOut}>
                Sign out
              </button>
            )}
            <span className="profile-location"></span>
          </div>
        </div>
        {googleEnabled && !account && open && <GoogleSignIn onCredential={signInWithGoogle} />}
        <div className="account-body">
          <h4 className="orders-title">My Orders</h4>
          <div className="orders-list" id="ordersList">
            {orders.length === 0 ? (
              <div className="orders-empty">
                <p>You have not placed any orders yet.</p>
                <Link className="btn small" to="/#collection" onClick={closeOverlay}>
                  Browse Sarees
                </Link>
              </div>
            ) : (
              orders.map((ord) => (
                <article className="order-card" key={ord.id}>
                  <div className="order-header">
                    <div>
                      <div className="order-id">{ord.id}</div>
                      <div className="order-date">{ord.date}</div>
                    </div>
                    <span className="badge-confirmed">{ord.status || 'Confirmed'}</span>
                  </div>
                  <div style={{ fontSize: 12.5, color: 'var(--muted)', paddingBottom: 10, borderBottom: '1px solid var(--line)', marginBottom: 10 }}>
                    <div>
                      Delivery: <strong style={{ color: 'var(--ink)' }}>{ord.estDelivery || '4-6 business days'}</strong>
                    </div>
                    <div>To: {ord.customer ? `${ord.customer.name}, ${ord.customer.address} (${ord.customer.pincode})` : 'Kochi, Kerala'}</div>
                  </div>
                  <div className="order-items-preview">
                    {(ord.items || []).map((item, i) => (
                      <OrderLine key={i} item={item} />
                    ))}
                  </div>
                  <div className="order-total-bar">
                    <span style={{ color: 'var(--muted)', fontSize: 12 }}>{ord.paymentMethod || 'UPI Payment'}</span>
                    <span>
                      Total: <b>{inr(ord.total)}</b>
                    </span>
                  </div>
                </article>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
