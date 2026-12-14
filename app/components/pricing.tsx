import TrackedLink from './tracked-link';

export default function Pricing() {
  const plans = [
    {
      name: 'Hacker',
      price: 'Free',
      cadence: 'No credit card needed',
      bestFor: 'Best for trying out',
      details: [
        '25 verifications and 100 zkFetches free each month',
        'Then $2.00 each, from prepaid credits',
        'Use AI tools for integration',
      ],
      cta: 'Start free →',
      href: 'https://docs.reclaimprotocol.org',
    },
    {
      name: 'Growth',
      price: '$0.20',
      cadence: 'Per verification · pay as you go',
      bestFor: 'Best for products in production',
      details: [
        '250 verifications and 1,000 zkFetches free each month',
        '$0.04 per zkFetch call after that',
        'No base fee, billed monthly for what you use',
      ],
      cta: 'Integrate now →',
      href: 'https://docs.reclaimprotocol.org',
      featured: true,
    },
    {
      name: 'Enterprise',
      price: 'Talk to us',
      cadence: '100,000 verifications free each month',
      bestFor: 'Best for full scale products',
      details: [
        '1M zkFetches free each month',
        'Then $0.10 per verification and $0.03 per zkFetch',
        'Custom volume pricing',
        'Brand theming',
        'Advanced verifications',
        'Dedicated support channel, 24-hour SLA',
        'Invoice billing and custom terms',
      ],
      cta: 'Speak to founder →',
      href: 'https://calendly.com/madhavanmalolan/call',
    },
  ];

  return (
    <section className="section-pad pricing-section" id="pricing">
      <div className="wrap">
        <div className="section-head">
          <div>
            <div className="eyebrow"><span className="dot"></span>Simple transparent pricing</div>
            <h2 style={{ marginTop: '12px' }}>Start with a test. Build from there.</h2>
          </div>
          <p className="right">
            Free to try, pay as you go in production, and custom terms at scale.
          </p>
        </div>
        <div className="pricing-grid">
          {plans.map((plan) => (
            <article className={`price-card${plan.featured ? ' price-card--featured' : ''}`} key={plan.name}>
              {plan.featured && <div className="price-badge mono">RECOMMENDED</div>}
              <div className="price-name mono">{plan.name}</div>
              <div className="price-amount">{plan.price}</div>
              <div className="price-cadence">{plan.cadence}</div>
              {plan.bestFor && <div className="price-included">{plan.bestFor}</div>}
              <ul className="price-details">
                {plan.details.map((detail) => <li key={detail}>{detail}</li>)}
              </ul>
              <TrackedLink className={`btn ${plan.featured ? 'btn-primary' : 'btn-ghost'}`} href={plan.href} placement="pricing" action={plan.name === 'Enterprise' ? 'booking' : 'navigate'}>{plan.cta}</TrackedLink>
            </article>
          ))}
        </div>

      </div>
    </section>
  );
}
