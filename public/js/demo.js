// Sample mode: 12 departments of a made-up company. What each agent shows on its monitor; a short list repeats.
const SCREEN = { exec: ['doc', 'doc', 'chart'], analytics: ['chart'], finance: ['chart', 'doc'], legal: ['doc'], sales: ['chat', 'doc', 'chat'], marketing: ['timeline', 'doc', 'doc', 'chart', 'timeline', 'doc', 'chat', 'chart'], support: ['chat'], events: ['doc', 'doc', 'chat'], it: ['code', 'chart'], dev: ['code'], quality: ['chart', 'chat'], training: ['doc', 'doc', 'timeline', 'chat'] };
const SHAPE = { exec: [0, '#ffd84a'], analytics: [0, '#38c6ff'], finance: [0, '#4be08a'], legal: [0, '#ff5a3c'], sales: [1, '#ff7a2e'], marketing: [1, '#ff3d9a'], support: [1, '#27e0c8'], events: [1, '#b06bff'], it: [2, '#3d8bff'], dev: [2, '#8b6bff'], quality: [2, '#a6ff5a'], training: [2, '#ffb02e'] };
const build = (texts, shape = SHAPE) => Object.entries(shape).map(([id, [tower, color]]) => { const [name, agents, jobs] = texts[id]; return { id, tower, color, name, agents, jobs, screen: SCREEN[id] }; });

// [department name, agents, what the agents are doing]
const en = {
  exec: ['Executive office', ['Daily report', 'Meeting assistant', 'Decision summary', 'Calendar'], ['Compiles the daily report', 'Writes meeting notes', 'Compares three offers', 'Sends tomorrow\'s plan']],
  analytics: ['Analytics', ['Sales analysis', 'Market overview', 'Competitor watch', 'Forecast', 'Survey analysis', 'Dashboard refresh'], ['Totals weekly sales', 'Updates the chart', 'Checks competitor prices', 'Forecasts next month']],
  finance: ['Finance', ['Invoices', 'Payment control', 'Expense sorting', 'Tax prep', 'Budget'], ['Checks an invoice', 'Matches a payment', 'Groups expenses', 'Updates the debt list']],
  legal: ['Legal', ['Contract review', 'Risk notes', 'Templates', 'Archive'], ['Reads a contract', 'Flags a risky clause', 'Fills in a template', 'Checks deadlines']],
  sales: ['Sales', ['New leads', 'Proposals', 'Call summaries', 'Follow-ups', 'CRM cleanup', 'Price quotes', 'WhatsApp replies'], ['Scores a new lead', 'Prepares a proposal', 'Replies to a client', 'Updates a CRM card']],
  marketing: ['Marketing', ['Reels script', 'Ad copy', 'SEO article', 'Campaign analysis', 'Design brief', 'Posting plan', 'Newsletter', 'Trend search'], ['Writes a Reels script', 'Reviews ad results', 'Edits an article', 'Looks for a trending topic']],
  support: ['Customer support', ['Chat replies', 'Complaint triage', 'Order status', 'Knowledge base', 'Review replies', 'Returns'], ['Replies to a customer', 'Checks an order', 'Routes a complaint', 'Updates the knowledge base']],
  events: ['Events', ['Guest list', 'Agenda', 'Reminders', 'Venue search'], ['Sends invitations', 'Builds the agenda', 'Compares venues', 'Writes a reminder']],
  it: ['IT', ['Server monitoring', 'Backups', 'Access rights', 'Error log', 'Security'], ['Checks the server', 'Verifies a backup', 'Traces an error', 'Plans an update']],
  dev: ['Development', ['Website', 'Mobile app', 'Payment module', 'Code review', 'Tests', 'Docs', 'Integrations', 'Performance'], ['Writes a new page', 'Runs the tests', 'Reviews code', 'Fixes a bug']],
  quality: ['Quality', ['Call review', 'Answer quality', 'Site check', 'Report'], ['Listens to a call', 'Rates an answer', 'Checks a form', 'Writes a report']],
  training: ['Training', ['Onboarding guide', 'Quiz builder', 'Video lesson', 'Q&A'], ['Writes lesson text', 'Prepares quiz questions', 'Answers a question', 'Checks results']],
};
export const COMPANY = { en: build(en) };
// The chat on support and sales monitors: [0 = customer, 1 = agent, text]
export const CHAT = {
  en: [[0, 'Hi, where is my order?'], [1, 'Hi! It is on the way and arrives today before 18:00.'], [0, 'Can I swap it if the size is wrong?'], [1, 'Of course, the courier can swap it tomorrow.'], [0, 'What is your wholesale price?'], [1, '12% off for 100 pieces or more.'], [0, 'Please send me the offer'], [1, 'Sent. Shall we call tomorrow at 11?'], [0, 'Yes, that works. Thanks!'], [1, 'Noted, have a great day!']],
};
