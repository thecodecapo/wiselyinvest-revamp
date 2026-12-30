export const services = [
  { href: '/sip', label: 'SIP Investment' },
  { href: '/mutual-funds', label: 'Mutual Funds' },
  { href: '/children-education-marriage', label: 'Children Education & Marriage' },
  { href: '/retirement-planning', label: 'Investing for Retirement' },
  { href: '/portfolio-management', label: 'PMS Access' },
  { href: '/sif', label: 'Specialized Investment Funds (SIF)' },
  { href: '/aif', label: 'Alternative Investment Funds (AIF)' },
  { href: '/bonds', label: 'Bonds' },
  { href: '/real-estate-bonds', label: 'Real Estate Bonds' },
  { href: '/unlisted-shares', label: 'Unlisted Shares' },
  { href: '/gift-city-nri-investment', label: 'GIFT City & NRI Investing' },
];

// Used by the menus, the home page and /tools. `home: true` puts a calculator on the home page.
export const tools = [
  { href: '/tools/sip-calculator', label: 'SIP Calculator', tag: 'Most used', blurb: 'What your monthly SIP could grow to, with an annual step-up.', home: true },
  { href: '/tools/lumpsum-calculator', label: 'Lumpsum Calculator', tag: 'Bonus or maturity amount?', blurb: 'What a one-time investment could grow to.', home: true },
  { href: '/tools/swp-calculator', label: 'SWP Calculator', tag: 'Regular income', blurb: 'Withdraw a fixed amount every month and see how long the money lasts.', home: true },
  { href: '/tools/child-education-calculator', label: 'Child Education', tag: 'For college fees', blurb: 'What college could cost by then, and the SIP to get there.', home: true },
  { href: '/tools/child-marriage-calculator', label: 'Child Marriage', tag: 'For the big day', blurb: 'What the wedding could cost by then, and the SIP to get there.', home: true },
  { href: '/tools/retirement-calculator', label: 'Retirement Corpus', tag: 'For life after work', blurb: 'How much you need to retire, and the SIP to build it.', home: true },
  { href: '/tools/goal-calculator', label: 'Goal Calculator', tag: 'Home, car, travel', blurb: 'Set any target and see the monthly SIP it takes.', home: false },
  { href: '/tools/lumpsum-vs-sip-calculator', label: 'Lumpsum vs SIP', tag: 'Compare', blurb: 'Invest a sum now or spread it out? Compare both.', home: false },
];

// Header CTA. AMFI's distributor FAQs (Q.8c) name "free portfolio review" as an inducement
// distributors should avoid, so the label leaves out "free". See README > Wording rules.
export const headerCta = { href: '/portfolio-review', label: 'Portfolio review' };
