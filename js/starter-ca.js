/* ---------- starter-ca: the ready-made CA Foundation template (pure data) ----------
   Chapter and unit names follow ICAI's own study material for May 2027 exams onwards
   (boslive.icai.org), read on 2 January 2027. Some are shortened. ICAI gives no units for
   several chapters, so those have no topics here either: nothing was made up to fill them.
   Exam rules are from ICAI's FAQ, updated 29 July 2026.
   Written in the paste format, like starter-templates.js. */

const ACCOUNTING = `
Theoretical Framework
- Meaning and scope of accounting
- Accounting concepts, principles and conventions
- Capital and revenue expenditures and receipts
- Contingent assets and contingent liabilities
- Accounting policies
- Valuation principles and accounting estimates
- Accounting standards
Accounting Process
- Journal entries
- Ledgers
- Trial balance
- Subsidiary books
- Cash book
- Rectification of errors
Bank Reconciliation Statement
Inventories
Depreciation and Amortisation
Bills of Exchange and Promissory Notes
Final Accounts of Sole Proprietors
- Non-manufacturing entities
- Manufacturing entities
Financial Statements of Not-for-Profit Organisations
Accounts from Incomplete Records
Partnership and LLP Accounts
- Introduction to partnership accounts
- Treatment of goodwill
- Admission of a new partner
- Retirement of a partner
- Death of a partner
- Dissolution of partnership firms and LLPs
Company Accounts
- Introduction to company accounts
- Issue, forfeiture and re-issue of shares
- Issue of debentures
- Bonus issue and right issue
- Redemption of preference shares
- Redemption of debentures
`;

const BUSINESS_LAWS = `
Indian Regulatory Framework
The Indian Contract Act, 1872
- Nature of contracts
- Consideration
- Other essential elements of a contract
- Performance of contract
- Breach of contract and its remedies
- Contingent and quasi contracts
- Contract of indemnity and guarantee
- Bailment and pledge
- Agency
The Sale of Goods Act, 1930
- Formation of the contract of sale
- Conditions and warranties
- Transfer of ownership and delivery of goods
- Unpaid seller
The Indian Partnership Act, 1932
- General nature of partnership
- Relations of partners
- Registration and dissolution of a firm
The Limited Liability Partnership Act, 2008
The Companies Act, 2013
The Negotiable Instruments Act, 1881
`;

// Paper 3 has no units except in Chapters 13 and 14. The other topics split up the chapter's own
// name. ICAI's page shows no name for Chapter 13, so it's called after its two units.
const QUANTITATIVE_APTITUDE = `
Maths: Ratio and Proportion, Indices, Logarithms
- Ratio and proportion
- Indices
- Logarithms
Maths: Equations
Maths: Linear Inequalities
Maths: Mathematics of Finance
Maths: Permutations and Combinations
- Permutations
- Combinations
Maths: Sequence and Series
- Arithmetic progressions
- Geometric progressions
Maths: Sets, Relations and Functions, Limits and Continuity
- Sets, relations and functions
- Limits and continuity
Maths: Differential and Integral Calculus
- Differential calculus
- Integral calculus
Reasoning: Number Series, Coding and Decoding, Odd Man Out
- Number series
- Coding and decoding
- Odd man out
Reasoning: Direction Sense Test
Reasoning: Seating Arrangements
Reasoning: Blood Relations
Statistics: Description of Data and Sampling
- Statistical description of data
- Sampling
Statistics: Central Tendency and Dispersion
- Measures of central tendency
- Dispersion
Statistics: Probability
Statistics: Theoretical Distributions
Statistics: Correlation and Regression
- Correlation
- Regression
Statistics: Index Numbers
`;

const BUSINESS_ECONOMICS = `
Nature and Scope of Business Economics
- Introduction
- Basic problems of an economy and the price mechanism
Theory of Demand and Supply
- Law of demand and elasticity of demand
- Theory of consumer behaviour
- Supply
Theory of Production and Cost
- Theory of production
- Theory of cost
Price Determination in Different Markets
- Meaning and types of markets
- Determination of prices
- Price and output in different market forms
Determination of National Income
- National income accounting
- The Keynesian theory
Business Cycles
Public Finance
- Fiscal functions, centre and state finance
- Market failure and government intervention
- The process of budget making
- Fiscal policy
Money Market
- Money demand: important theories
- Money supply
- Monetary policy
International Trade
- Theories of international trade
- Instruments of trade policy
- Trade negotiations
- Exchange rate and its economic effects
- International capital movements
Indian Economy
`;

const CA_PAPER = {
  id: 'ca-foundation-paper', name: 'CA Foundation, one paper (100)', mode: 'weighted', formula: '',
  note: 'To pass you need at least 40 in each paper and 50% overall, in one sitting. In Papers 3 and 4, each wrong answer loses 0.25, so enter those marks after that.',
  parts: [{ id: 'paper', name: 'Paper', max: 100, weight: 100, key: 'Paper' }],
  grades: [],
};
const paper = (name, hue, chapters) => ({ name, hue, credits: null, schemeId: CA_PAPER.id, chapters: chapters.trim() });

export const CA_TEMPLATES = [
  {
    id: 'ca-foundation',
    name: 'CA Foundation',
    about: 'All four papers, with the chapters in ICAI’s study material for May 2027 exams onwards.',
    check: 'From ICAI’s study material, read on 2 January 2027. ICAI lists no units for some chapters, so add your own topics there. Sitting an earlier exam? Compare it with boslive.icai.org first.',
    updated: '2027-01-02',
    term: { name: 'CA Foundation', kind: 'pct', target: 60 },
    schemes: [CA_PAPER],
    subjects: [
      paper('Accounting', 1, ACCOUNTING),
      paper('Business Laws', 4, BUSINESS_LAWS),
      paper('Quantitative Aptitude', 0, QUANTITATIVE_APTITUDE),
      paper('Business Economics', 2, BUSINESS_ECONOMICS),
    ],
  },
];
