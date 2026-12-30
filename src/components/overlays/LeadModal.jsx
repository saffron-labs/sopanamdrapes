import { useEffect, useRef, useState } from 'react';
import { submitLead } from '../../lib/track';
import { useShop } from '../../context/ShopContext';
import { CloseIcon } from '../icons';

const COPY = {
  hold: {
    title: 'Want help with this look?',
    body: 'Leave your WhatsApp number and our stylist can message you about the blouse, the drape or delivery before you buy.',
    button: 'Ask a stylist',
    skip: 'Skip, just show my bag',
  },
};

/** Asks for a WhatsApp number. It goes to the store's customer list in the admin; a person there writes back. */
function LeadForm({ kind }) {
  const { lead, setLead, closeLead, toast } = useShop();
  const c = COPY[kind] || COPY.hold;
  const [name, setName] = useState(lead?.name || '');
  const [phone, setPhone] = useState(lead?.phone || '');
  const [error, setError] = useState(false);
  const nameRef = useRef(null);
  const phoneRef = useRef(null);
  const goRef = useRef(null);

  useEffect(() => {
    const t = setTimeout(() => (lead?.phone ? goRef : nameRef).current?.focus(), 30);
    return () => clearTimeout(t);
  }, [lead]);

  function submit(e) {
    e.preventDefault();
    if (!/^[6-9]\d{9}$/.test(phone.trim())) {
      setError(true);
      phoneRef.current?.focus();
      return;
    }
    setLead({ name: name.trim(), phone: phone.trim(), via: kind });
    submitLead({ name: name.trim(), phone: phone.trim(), via: kind });
    closeLead(true);
    toast(`Thank you. Our stylist can now reach you on +91 ${phone.trim()}`);
  }

  return (
    <form className="lead-box" id="leadForm" noValidate onSubmit={submit}>
      <button className="ibtn lead-x" type="button" aria-label="Close" onClick={() => closeLead(true)}>
        <CloseIcon />
      </button>
      <p className="lead-k">Sopanam Drapes</p>
      <h3 id="leadTitle">{c.title}</h3>
      <p className="lead-p">{c.body}</p>
      <label htmlFor="leadName">Your name</label>
      <input ref={nameRef} id="leadName" autoComplete="name" value={name} placeholder="e.g. Anjali" onChange={(e) => setName(e.target.value)} />
      <label htmlFor="leadPhone">WhatsApp number</label>
      <div className="lead-tel">
        <span>+91</span>
        <input
          ref={phoneRef}
          id="leadPhone"
          type="tel"
          inputMode="numeric"
          maxLength={10}
          autoComplete="tel-national"
          value={phone}
          placeholder="10-digit mobile"
          onChange={(e) => {
            setPhone(e.target.value.replace(/\D/g, '').slice(0, 10));
            setError(false);
          }}
        />
      </div>
      <small className="lead-err" hidden={!error}>
        Enter the 10-digit number you use on WhatsApp.
      </small>
      <button ref={goRef} className="btn lead-go" type="submit">
        {c.button}
      </button>
      <button className="lead-skip" type="button" onClick={() => closeLead(true)}>
        {c.skip}
      </button>
      <p className="lead-fine">We only message you about this look. No spam, no calls.</p>
    </form>
  );
}

export function LeadModal() {
  const { leadPrompt, closeLead } = useShop();
  if (!leadPrompt) return null;
  return (
    <div
      className="lead-modal"
      id="leadModal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="leadTitle"
      data-kind={leadPrompt.kind}
      onClick={(e) => e.target === e.currentTarget && closeLead(true)}
    >
      <LeadForm key={leadPrompt.kind} kind={leadPrompt.kind} />
    </div>
  );
}
