/* ---------- starter-cbse: the ready-made CBSE Class 12 and Class 10 templates (pure data) ----------
   From CBSE's own 2026-27 syllabus PDFs (cbseacademic.nic.in), read on 1 January 2027. Chapter names
   follow the syllabus. Topic names are short labels, not the official wording. Topics CBSE says are
   never tested in the board exam are left out, and chapters that are only tested inside school say so.
   Written in the paste format, like starter-templates.js. */
import { libraryScheme } from './marks.js';

const PHYSICS_12 = `
Electric Charges and Fields
- Electric charge and its conservation
- Coulomb's law and superposition
- Electric field and field lines
- Electric dipole and its torque
- Electric flux and Gauss's theorem
Electrostatic Potential and Capacitance
- Electric potential and potential difference
- Equipotential surfaces
- Potential energy of charges and dipoles
- Conductors, dielectrics and polarisation
- Capacitors in series and parallel
- Energy stored in a capacitor
Current Electricity
- Drift velocity and mobility
- Ohm's law and V-I characteristics
- Resistivity and temperature
- Electrical energy and power
- Cells, EMF and internal resistance
- Kirchhoff's rules
- Wheatstone bridge
Moving Charges and Magnetism
- Oersted's experiment
- Biot-Savart law
- Ampere's law and the solenoid
- Force on a moving charge
- Force on and between current-carrying conductors
- Torque on a current loop
- Moving coil galvanometer
Magnetism and Matter
- Bar magnet and its field lines
- Magnetic dipole in a uniform field
- Para-, dia- and ferromagnetic materials
- Effect of temperature on magnetism
Electromagnetic Induction
- Faraday's laws
- Lenz's law
- Self and mutual induction
Alternating Current
- Peak and RMS values
- Reactance and impedance
- LCR series circuit and resonance
- Power factor and wattless current
- AC generator
- Transformer
Electromagnetic Waves
- Displacement current
- Nature of electromagnetic waves
- Electromagnetic spectrum and its uses
Ray Optics and Optical Instruments
- Spherical mirrors
- Refraction and total internal reflection
- Refraction at spherical surfaces
- Lenses and the lens maker's formula
- Power and combination of lenses
- Refraction through a prism
- Microscopes and telescopes
Wave Optics
- Wavefronts and Huygens' principle
- Laws of reflection and refraction from wavefronts
- Interference and Young's double slit
- Diffraction at a single slit
Dual Nature of Radiation and Matter
- Photoelectric effect
- Hertz and Lenard's observations
- Einstein's photoelectric equation
- Matter waves and the de Broglie relation
Atoms
- Alpha scattering and Rutherford's model
- Bohr model of the hydrogen atom
- Hydrogen line spectra
Nuclei
- Composition and size of the nucleus
- Nuclear force
- Mass defect and binding energy
- Fission and fusion
Semiconductor Electronics
- Energy bands
- Intrinsic and extrinsic semiconductors
- p-n junction
- Diode in forward and reverse bias
- Diode as a rectifier
`;

const CHEMISTRY_12 = `
Solutions
- Types of solutions and concentration
- Solubility
- Vapour pressure of liquid solutions
- Ideal and non-ideal solutions
- Colligative properties and molar mass
- Abnormal molar masses
Electrochemistry
- Galvanic cells
- Nernst equation
- Conductance of electrolytic solutions
- Electrolytic cells and electrolysis
- Batteries and fuel cells
- Corrosion
Chemical Kinetics
- Rate of a reaction
- Factors influencing the rate
- Integrated rate equations
- Temperature and the rate
- Collision theory
The d- and f-Block Elements
- Position and electronic configuration
- General properties of transition elements
- Important compounds of transition elements
- Lanthanoids
- Actinoids
- Applications of d- and f-block elements
Coordination Compounds
- Werner's theory
- Important terms
- Nomenclature
- Isomerism
- Bonding in coordination compounds
- Metal carbonyls
- Importance and applications
Haloalkanes and Haloarenes
- Classification and nomenclature
- Nature of the C-X bond
- Preparation of haloalkanes and haloarenes
- Physical properties
- Chemical reactions
- Polyhalogen compounds
Alcohols, Phenols and Ethers
- Classification and nomenclature
- Structures of functional groups
- Alcohols and phenols
- Commercially important alcohols
- Ethers
Aldehydes, Ketones and Carboxylic Acids
- Nomenclature and structure of the carbonyl group
- Preparation of aldehydes and ketones
- Properties and reactions of aldehydes and ketones
- Uses of aldehydes and ketones
- Preparation of carboxylic acids
- Properties and reactions of carboxylic acids
- Uses of carboxylic acids
Amines
- Structure, classification and nomenclature
- Preparation of amines
- Properties and reactions of amines
- Preparation of diazonium salts
- Reactions and uses of diazonium salts
Biomolecules
- Carbohydrates
- Proteins
- Enzymes
- Vitamins
- Nucleic acids
- Hormones
`;

const MATHS_12 = `
Relations and Functions
- Types of relations
- One-to-one and onto functions
Inverse Trigonometric Functions
- Domain, range and principal value branch
- Graphs
Matrices
- Types of matrices
- Operations on matrices
- Transpose, symmetric and skew-symmetric matrices
- Invertible matrices
Determinants
- Determinants, minors and cofactors
- Area of a triangle
- Adjoint and inverse
- Solving linear equations with the inverse
Continuity and Differentiability
- Continuity
- Differentiability and the chain rule
- Inverse trigonometric and implicit functions
- Exponential and logarithmic functions
- Logarithmic differentiation
- Parametric forms
- Second order derivatives
Applications of Derivatives
- Rate of change
- Increasing and decreasing functions
- Maxima and minima
Integrals
- Integration as the inverse of differentiation
- Integration by substitution
- Integration by partial fractions
- Integration by parts
- Fundamental theorem of calculus
- Definite integrals and their properties
Application of the Integrals
- Area under lines, circles, parabolas and ellipses
Differential Equations
- Order and degree
- General and particular solutions
- Separation of variables
- Homogeneous equations
- Linear equations
Vectors
- Types of vectors and direction cosines
- Addition and multiplication by a scalar
- Section formula
- Dot product
- Cross product
Three-dimensional Geometry
- Direction cosines and ratios of a line
- Equations of a line
- Skew lines and shortest distance
- Angle between two lines
Linear Programming
- Constraints and the objective function
- Graphical method
- Feasible region and optimal solutions
Probability
- Conditional probability
- Multiplication theorem
- Independent events
- Total probability and Bayes' theorem
`;

const BIOLOGY_12 = `
Sexual Reproduction in Flowering Plants
- Flower structure and gametophytes
- Pollination and outbreeding devices
- Pollen-pistil interaction
- Double fertilisation
- Endosperm, embryo, seed and fruit
- Apomixis, parthenocarpy and polyembryony
Human Reproduction
- Male and female reproductive systems
- Gametogenesis
- Menstrual cycle
- Fertilisation and implantation
- Pregnancy, parturition and lactation
Reproductive Health
- Sexually transmitted diseases
- Birth control and MTP
- Amniocentesis
- Infertility and assisted reproduction
Principles of Inheritance and Variation
- Mendelian inheritance
- Incomplete dominance and co-dominance
- Multiple alleles, pleiotropy and polygenic inheritance
- Chromosome theory and sex determination
- Linkage and crossing over
- Mendelian and chromosomal disorders
Molecular Basis of Inheritance
- DNA as the genetic material
- Structure and packaging of DNA
- Replication
- Transcription, genetic code and translation
- Gene regulation and the lac operon
- Genome projects and DNA fingerprinting
Evolution
- Origin of life
- Evidence for evolution
- Darwin and the modern synthetic theory
- Variation and natural selection
- Gene flow, genetic drift and Hardy-Weinberg
- Adaptive radiation and human evolution
Human Health and Diseases
- Pathogens and common diseases
- Immunity and vaccines
- Cancer, HIV and AIDS
- Drug and alcohol abuse
Microbes in Human Welfare
- Food processing and industrial production
- Sewage treatment and energy
- Biocontrol agents and biofertilisers
- Antibiotics
Biotechnology: Principles and Processes
- Genetic engineering (recombinant DNA)
Biotechnology and its Applications
- Insulin, vaccines and gene therapy
- Stem cell technology
- Genetically modified organisms and Bt crops
- Transgenic animals
- Biosafety, biopiracy and patents
Organisms and Populations
- Population interactions
- Population attributes
Ecosystem
- Patterns and components
- Productivity and decomposition
- Energy flow
- Ecological pyramids
Biodiversity and its Conservation
- Patterns and importance of biodiversity
- Loss of biodiversity
- Conservation, hotspots and protected areas
`;

const SCIENCE_10 = `
Chemical Reactions and Equations
- Balanced chemical equations
- Combination, decomposition and displacement
- Double displacement and precipitation
- Endothermic and exothermic reactions
- Oxidation and reduction
Acids, Bases and Salts
- Properties of acids and bases
- Indicators and neutralisation
- pH scale and its importance
- Sodium hydroxide, bleaching powder and baking soda
- Washing soda and plaster of Paris
Metals and Non-metals
- Properties of metals and non-metals
- Reactivity series
- Ionic compounds
- Basic metallurgical processes
- Corrosion and its prevention
Carbon and its Compounds
- Covalent bonds and the versatile nature of carbon
- Saturated and unsaturated hydrocarbons
- Homologous series and nomenclature
- Chemical properties of carbon compounds
- Ethanol and ethanoic acid
- Soaps and detergents
Life Processes
- Nutrition
- Respiration
- Transport
- Excretion
Control and Coordination
- Tropic movements and plant hormones
- Nervous system
- Voluntary, involuntary and reflex actions
- Animal hormones
Reproduction
- Asexual reproduction
- Sexual reproduction
- Reproductive health
Heredity
- Mendel's laws of inheritance
- Sex determination
Light: Reflection and Refraction
- Spherical mirrors and the mirror formula
- Laws of refraction and refractive index
- Lenses and the lens formula
- Magnification and power of a lens
The Human Eye and the Colourful World
- Lens in the human eye
- Defects of vision and their correction
- Refraction through a prism and dispersion
- Scattering of light
Electricity
- Current and potential difference
- Ohm's law, resistance and resistivity
- Resistors in series and parallel
- Heating effect of current
- Electric power
Magnetic Effects of Electric Current
- Magnetic field and field lines
- Field of a conductor, coil and solenoid
- Force on a conductor and Fleming's left-hand rule
- Direct and alternating current
- Domestic electric circuits
Our Environment
- Ecosystem
- Ozone depletion
- Waste and biodegradable substances
`;

const MATHS_10 = `
Real Numbers
- Fundamental theorem of arithmetic
- Proofs of irrationality
Polynomials
- Zeros of a polynomial
- Zeros and coefficients of quadratics
Pair of Linear Equations in Two Variables
- Graphical method and consistency
- Conditions for the number of solutions
- Substitution
- Elimination
- Situational problems
Quadratic Equations
- Standard form
- Solving by factorisation
- Quadratic formula
- Discriminant and nature of roots
- Situational problems
Arithmetic Progressions
- The nth term
- Sum of the first n terms
- Daily life problems
Coordinate Geometry
- Distance formula
- Section formula
Triangles
- Basic proportionality theorem and its converse
- Criteria for similarity
Circles
- Tangent and radius at the point of contact
- Tangents from an external point
Introduction to Trigonometry
- Trigonometric ratios
- Values at 0°, 30°, 45°, 60° and 90°
- Relationships between the ratios
Trigonometric Identities
- Proof and use of sin²A + cos²A = 1
- Simple identities
Heights and Distances
- Angles of elevation and depression
- Problems with up to two right triangles
Areas Related to Circles
- Area of a sector
- Area of a segment
Surface Areas and Volumes
- Surface areas of combined solids
- Volumes of combined solids
Statistics
- Mean of grouped data
- Median of grouped data
- Mode of grouped data
Probability
- Classical definition
- Simple problems
`;

// CBSE lists chapters here, with learning outcomes instead of topics, so the topics come from those
const SOCIAL_10 = `
History: The Rise of Nationalism in Europe
- French Revolution and the nation state
- Social movements of the time
- Growth of nationalism
- Reasons that led to the First World War
- Map work
History: Nationalism in India
- Effects of the First World War
- Khilafat and Non-Cooperation
- Strategies of Gandhiji and other leaders
- The sense of collective belonging
- Map work
History: The Making of a Global World
- The pre-modern world
- The nineteenth century, 1815 to 1914 (internal only)
- The inter-war economy (internal only)
- Rebuilding the world economy (internal only)
History: The Age of Industrialisation (internal only)
- Before and after industrialisation
- Impact on the colonies and India
History: Print Culture and the Modern World
- Print from East Asia to Europe and India
- Manuscripts and print compared
- The print revolution and its impact
Geography: Resources and Development
- Resource planning and development
- Land use in India
- Making better use of resources
Geography: Forest and Wildlife Resources
- Importance of conservation
- Grazing, wood cutting and development works
- Conserving biodiversity
Geography: Water Resources
- Conserving water
- Multipurpose projects
Geography: Agriculture
- Role in the economy and society
- Types of farming and crops
- Challenges for farmers
Geography: Minerals and Energy Resources
Geography: Manufacturing Industries
- Types of industries
- Raw materials and location
- Impact on the environment
Geography: Lifelines of National Economy
- Map work
- Project (internal only)
Political Science: Power-sharing
- Why democracies share power
- Belgium and Sri Lanka
- Power sharing in India
Political Science: Federalism
- How federalism works in India
- Policies and politics that strengthened it
Political Science: Gender, Religion and Caste
- Their role in a democracy
- Healthy and unhealthy differences
Political Science: Political Parties
- Role, purpose and number of parties
- How parties get elected
- The right to vote
Political Science: Outcomes of Democracy
- Quality of government
- Economic well-being and inequality
- Social differences, freedom and dignity
Economics: Development
- Development goals
- Per capita income
- Different views on development
Economics: Sectors of the Indian Economy
- Sectors and their contribution
- Organised and unorganised sectors
- Public and private sectors
Economics: Money and Credit
- Money as a medium of exchange
- Sources of credit
- Self-help groups
Economics: Globalisation and the Indian Economy
- What globalisation is
- Factors that enabled globalisation
- Production across countries (internal only)
- World Trade Organisation (internal only)
- The struggle for a fair globalisation (internal only)
Economics: Consumer Rights (project, internal only)
`;

const THEORY_AND_PRACTICAL = libraryScheme('school-70-30');
const THEORY_AND_INTERNAL = libraryScheme('school');

const subject = (name, hue, scheme, chapters) => ({ name, hue, credits: null, schemeId: scheme.id, chapters: chapters.trim() });

const CHECK = 'From CBSE’s own 2026–27 syllabus, read on 1 January 2027. Your school may teach it in a different order, so compare it with cbseacademic.nic.in.';

export const CBSE_TEMPLATES = [
  {
    id: 'cbse-12-science',
    name: 'CBSE Class 12 Science',
    about: 'Physics, Chemistry, Maths and Biology for 2026–27. Untick the ones you don’t take. Topics that CBSE says aren’t tested in the board exam are left out.',
    check: CHECK,
    updated: '2027-01-01',
    term: { name: 'Class 12, 2026–27', kind: 'pct', target: 85 },
    schemes: [THEORY_AND_PRACTICAL, THEORY_AND_INTERNAL],
    subjects: [
      subject('Physics', 3, THEORY_AND_PRACTICAL, PHYSICS_12),
      subject('Chemistry', 2, THEORY_AND_PRACTICAL, CHEMISTRY_12),
      subject('Mathematics', 0, THEORY_AND_INTERNAL, MATHS_12),
      subject('Biology', 4, THEORY_AND_PRACTICAL, BIOLOGY_12),
    ],
  },
  {
    id: 'cbse-10',
    name: 'CBSE Class 10',
    about: 'Science, Maths and Social Science for 2026–27. Parts marked “internal only” are tested by your school, not in the board exam.',
    check: CHECK,
    updated: '2027-01-01',
    term: { name: 'Class 10, 2026–27', kind: 'pct', target: 85 },
    schemes: [THEORY_AND_INTERNAL],
    subjects: [
      subject('Science', 3, THEORY_AND_INTERNAL, SCIENCE_10),
      subject('Mathematics', 0, THEORY_AND_INTERNAL, MATHS_10),
      subject('Social Science', 1, THEORY_AND_INTERNAL, SOCIAL_10),
    ],
  },
];
