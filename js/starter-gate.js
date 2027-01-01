/* ---------- starter-gate: the ready-made GATE Computer Science template (pure data) ----------
   From the GATE 2027 organising institute's own PDFs (gate2027.iitm.ac.in: CS and General Aptitude),
   read on 1 January 2027. Topic names are short labels, not the official wording.
   It's one subject, because GATE is one paper with one score: 15 marks of aptitude and 85 of the rest.
   Written in the paste format, like starter-templates.js. */
import { libraryScheme } from './marks.js';

const COMPUTER_SCIENCE = `
Maths: Discrete Mathematics
- Propositional and first order logic
- Sets, relations and functions
- Partial orders and lattices
- Monoids and groups
- Graphs: connectivity, matching and colouring
- Counting
- Recurrence relations and generating functions
Maths: Linear Algebra
- Matrices and determinants
- Systems of linear equations
- Eigenvalues and eigenvectors
- LU decomposition
Maths: Calculus
- Limits, continuity and differentiability
- Maxima and minima
- Mean value theorem
- Integration
Maths: Probability and Statistics
- Random variables
- Uniform, normal and exponential distributions
- Poisson and binomial distributions
- Mean, median, mode and standard deviation
- Conditional probability and Bayes theorem
Digital Logic
- Boolean algebra
- Minimisation: algebra, Karnaugh map and tabular method
- Combinational circuits
- Sequential circuits
- Number representation and arithmetic
Computer Organization and Architecture
- Instruction set and addressing modes
- ALU design
- Control unit: hardwired and microprogrammed
- Memory hierarchy and cache mapping
- I/O: interrupts and DMA
- Pipelining and hazards
Programming and Data Structures
- Programming in C
- Recursion
- Arrays
- Stacks and queues
- Linked lists
- Trees and binary search trees
- Binary heaps
- Graphs
Algorithms
- Searching, sorting and hashing
- Time and space complexity
- Greedy
- Dynamic programming
- Divide and conquer
- Graph traversals
- Minimum spanning trees
- Shortest paths
Theory of Computation
- Regular expressions and finite automata
- Context-free grammars and push-down automata
- Regular and context-free languages
- Pumping lemma
- Turing machines and undecidability
Compiler Design
- Lexical analysis
- Parsing
- Syntax-directed translation
- Runtime environments
- Intermediate code generation
- Local optimisation
- Data flow analyses
Operating System
- System calls, processes and threads
- Inter-process communication
- Concurrency and synchronisation
- Deadlock
- CPU and I/O scheduling
- Memory management and virtual memory
- File systems
Databases
- ER model
- Relational algebra and tuple calculus
- SQL
- Integrity constraints and normal forms
- File organisation and indexing
- Transactions and concurrency control
Computer Networks
- Layering
- Switching and performance metrics
- Error detection, medium access control and Ethernet
- Distance vector and link state routing
- IPv4: fragmentation, CIDR and NAT
- TCP: flow and congestion control, socket API
- DNS and HTTP
Aptitude: Verbal
- English grammar
- Vocabulary in context
- Reading and comprehension
- Narrative sequencing
Aptitude: Quantitative
- Data interpretation
- Ratios, percentages and powers
- Exponents and logarithms
- Permutations, combinations and series
- Mensuration and geometry
- Elementary statistics and probability
Aptitude: Analytical
- Deduction and induction
- Analogy
- Numerical relations and reasoning
Aptitude: Spatial
- Transformation of shapes
- Paper folding, cutting and patterns
`;

const GATE_PAPER = libraryScheme('gate');

export const GATE_TEMPLATES = [
  {
    id: 'gate-cs',
    name: 'GATE Computer Science 2027',
    about: 'The whole paper as one subject: all 10 sections with Engineering Mathematics, and General Aptitude.',
    check: 'From the official GATE 2027 syllabus, read on 1 January 2027. It can change each year, so compare it with gate2027.iitm.ac.in.',
    updated: '2027-01-01',
    term: { name: 'GATE 2027', kind: 'pct', target: 65 },
    schemes: [GATE_PAPER],
    subjects: [{ name: 'Computer Science', hue: 5, credits: null, schemeId: GATE_PAPER.id, chapters: COMPUTER_SCIENCE.trim() }],
  },
];
