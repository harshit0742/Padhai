/* ---------- starter-templates: ready-made templates that come with Padhai (pure data, no DOM) ---------- */
// A template is what you'd otherwise type by hand: a term, its subjects, their chapters and topics,
// and the marking scheme. It never holds marks, notes, tasks, dates or progress.
//
// Chapters are written like the "paste chapters" box: one chapter per line, and a line starting
// with "-" is a topic of the chapter above it. chapters.js (parseChapters) turns them into a syllabus.
//
// The CBSE, GATE and CA ones are in starter-cbse.js, starter-gate.js and starter-ca.js. For JEE and NEET, the unit
// names and order follow the syllabus as several coaching sites list it (checked
// 1 January 2027). NTA's own PDF has not been compared yet, which is why `check` tells
// students to do that. Topic names are short labels, not the official wording.

import { CBSE_TEMPLATES } from './starter-cbse.js';
import { GATE_TEMPLATES } from './starter-gate.js';
import { CA_TEMPLATES } from './starter-ca.js';

const NEGATIVE = 'Enter your marks after negative marking: +4 for a right answer, −1 for a wrong one.';

// One subject's paper. Entrance exams have no grades, since ranks depend on everyone else's marks
const paper = (id, name, max) => ({
  id, name, mode: 'weighted', formula: '', note: NEGATIVE,
  parts: [{ id: 'paper', name: 'Paper', max, weight: 100, key: 'Paper' }],
  grades: [],
});

const JEE_PHYSICS = `
Units and Measurements
- SI units
- Least count and significant figures
- Errors in measurement
- Dimensional analysis
Kinematics
- Motion in a straight line
- Motion graphs
- Relative velocity
- Projectile motion
- Uniform circular motion
Laws of Motion
- Newton's laws
- Momentum and impulse
- Friction
- Level and banked roads
Work, Energy and Power
- Work-energy theorem
- Potential energy of a spring
- Motion in a vertical circle
- Collisions
Rotational Motion
- Centre of mass
- Torque
- Angular momentum
- Moment of inertia
- Parallel and perpendicular axis theorems
Gravitation
- Universal law of gravitation
- Variation of g
- Kepler's laws
- Escape and orbital velocity
- Energy of a satellite
Properties of Solids and Liquids
- Elasticity
- Pascal's law
- Viscosity and Stokes' law
- Bernoulli's principle
- Surface tension and capillarity
- Heat transfer
Thermodynamics
- Zeroth and first laws
- Isothermal and adiabatic processes
- Second law
- Reversible and irreversible processes
Kinetic Theory of Gases
- Ideal gas equation
- Pressure and RMS speed
- Equipartition of energy
- Mean free path
Oscillations and Waves
- Simple harmonic motion
- Spring and simple pendulum
- Progressive waves
- Superposition and standing waves
- Beats
Electrostatics
- Coulomb's law
- Electric field and dipole
- Gauss's law
- Electric potential
- Capacitors and dielectrics
Current Electricity
- Drift velocity
- Ohm's law
- Kirchhoff's laws
- Wheatstone and metre bridge
Magnetic Effects of Current and Magnetism
- Biot-Savart law
- Ampere's law
- Lorentz force
- Moving coil galvanometer
- Magnetic materials
Electromagnetic Induction and Alternating Currents
- Faraday's and Lenz's laws
- Eddy currents
- Self and mutual inductance
- LCR circuits and resonance
- Transformers
Electromagnetic Waves
- Displacement current
- Electromagnetic spectrum
Optics
- Mirrors and lenses
- Total internal reflection
- Prism
- Microscope and telescope
- Huygens' principle
- Young's double slit
- Single-slit diffraction
- Polarisation
Dual Nature of Matter and Radiation
- Photoelectric effect
- Einstein's photoelectric equation
- de Broglie waves
Atoms and Nuclei
- Rutherford and Bohr models
- Hydrogen spectrum
- Mass defect and binding energy
- Fission and fusion
Electronic Devices
- Semiconductors
- p-n junction diode
- Rectifiers
- LED, photodiode and solar cell
- Zener diode as a regulator
- Logic gates
Experimental Skills
- Vernier calipers and screw gauge
- Young's modulus
- Metre bridge
- Diode and Zener curves
`;

const JEE_CHEMISTRY = `
Some Basic Concepts in Chemistry
- Laws of chemical combination
- Mole concept
- Stoichiometry
Atomic Structure
- Bohr model
- Quantum numbers
- Orbitals and electronic configuration
Chemical Bonding and Molecular Structure
- Ionic and covalent bonding
- VSEPR theory
- Hybridisation
- Molecular orbital theory
Chemical Thermodynamics
- Enthalpy and Hess's law
- Entropy
- Gibbs energy
Solutions
- Concentration terms
- Raoult's law
- Colligative properties
Equilibrium
- Chemical equilibrium
- Le Chatelier's principle
- Ionic equilibrium and pH
- Buffer solutions
Redox Reactions and Electrochemistry
- Oxidation number
- Conductance and Kohlrausch's law
- Electrochemical cells
- Nernst equation
Chemical Kinetics
- Rate law and order of reaction
- Half-life
- Arrhenius equation
Classification of Elements and Periodicity in Properties
- Periodic table and blocks
- Periodic trends
p-Block Elements
- Groups 13 to 18: general trends
- First element of each group
d- and f-Block Elements
- Transition elements
- Potassium dichromate and permanganate
- Lanthanoids and actinoids
Coordination Compounds
- Werner's theory and naming
- Isomerism
- Valence bond theory
- Crystal field theory
Purification and Characterisation of Organic Compounds
- Purification methods and chromatography
- Qualitative analysis
- Quantitative analysis
Some Basic Principles of Organic Chemistry
- IUPAC naming
- Isomerism
- Electronic effects
- Reaction intermediates
Hydrocarbons
- Alkanes
- Alkenes
- Alkynes
- Aromatic hydrocarbons
Organic Compounds Containing Halogens
- Haloalkanes
- Haloarenes
- Substitution mechanisms
Organic Compounds Containing Oxygen
- Alcohols
- Phenols and ethers
- Aldehydes and ketones
- Carboxylic acids
Organic Compounds Containing Nitrogen
- Amines
- Diazonium salts
Biomolecules
- Carbohydrates
- Proteins
- Vitamins
- Nucleic acids
Principles Related to Practical Chemistry
- Functional group tests
- Salt analysis
- Titrations
`;

const JEE_MATHS = `
Sets, Relations and Functions
- Sets and their operations
- Equivalence relations
- One-one and onto functions
- Composition of functions
Complex Numbers and Quadratic Equations
- Argand plane
- Modulus and argument
- Roots and coefficients
Matrices and Determinants
- Matrix operations
- Determinants
- Adjoint and inverse
- Systems of linear equations
Permutations and Combinations
- Counting principle
- Permutations
- Combinations
Binomial Theorem and its Simple Applications
- General term
- Middle term
Sequence and Series
- Arithmetic progression
- Geometric progression
- AM and GM
Limit, Continuity and Differentiability
- Limits
- Continuity
- Differentiation
- Increasing and decreasing functions
- Maxima and minima
Integral Calculus
- Substitution, parts and partial fractions
- Fundamental theorem
- Properties of definite integrals
- Area under curves
Differential Equations
- Order and degree
- Separable equations
- First-order linear equations
Co-ordinate Geometry
- Straight lines
- Circle
- Parabola
- Ellipse
- Hyperbola
Three Dimensional Geometry
- Direction cosines and ratios
- Lines in space
- Skew lines and shortest distance
Vector Algebra
- Components of a vector
- Dot product
- Cross product
Statistics and Probability
- Mean, median and mode
- Variance and standard deviation
- Bayes' theorem
- Probability distributions
Trigonometry
- Identities and functions
- Inverse trigonometric functions
`;

const NEET_PHYSICS = `
Physics and Measurement
- Units and measurement
- Errors and significant figures
- Dimensional analysis
Kinematics
- Motion in a straight line
- Motion in a plane
- Projectile motion
- Uniform circular motion
Laws of Motion
- Newton's laws
- Impulse and momentum
- Friction
- Circular motion and forces
Work, Energy and Power
- Work-energy theorem
- Kinetic and potential energy
- Conservation of energy
- Collisions
Rotational Motion
- Centre of mass
- Torque
- Angular momentum
- Moment of inertia
Gravitation
- Kepler's laws
- Variation of g
- Gravitational potential
- Escape velocity and satellites
Properties of Solids and Liquids
- Elasticity
- Pascal's law and fluid pressure
- Viscosity
- Surface tension
- Bernoulli's principle
- Thermal expansion and heat transfer
Thermodynamics
- Laws of thermodynamics
- Isothermal and adiabatic processes
Kinetic Theory of Gases
- Ideal gas equation
- RMS speed
- Equipartition of energy
Oscillations and Waves
- Simple harmonic motion
- Wave motion
- Standing waves
- Beats
Electrostatics
- Coulomb's law
- Electric field
- Gauss's law
- Electric potential
- Capacitance
Current Electricity
- Ohm's law
- Kirchhoff's laws
- Wheatstone and metre bridge
Magnetic Effects of Current and Magnetism
- Biot-Savart law
- Ampere's law
- Force on moving charges
- Galvanometer
- Magnetic materials
Electromagnetic Induction and Alternating Currents
- Faraday's and Lenz's laws
- Inductance
- AC circuits
- Transformers
Electromagnetic Waves
- Displacement current
- Electromagnetic spectrum
Optics
- Reflection and refraction
- Lenses and optical instruments
- Prism
- Interference
- Diffraction
- Polarisation
Dual Nature of Matter and Radiation
- Photoelectric effect
- Einstein's photoelectric equation
- de Broglie wavelength
Atoms and Nuclei
- Bohr model
- Spectral series
- Binding energy
- Fission and fusion
Electronic Devices
- Semiconductors
- p-n junction and diodes
- Logic gates
Experimental Skills
- Vernier calipers and screw gauge
- Simple pendulum
- Metre bridge
- Focal length by parallax
- Diode and Zener curves
`;

// NEET lists the same 20 Chemistry units as JEE Main
const NEET_CHEMISTRY = JEE_CHEMISTRY;

// The official list has one Biology syllabus of 10 units. The paper is usually taught as Botany and
// Zoology, so its chapters are shared out here the way coaching classes do it.
const NEET_BOTANY = `
Diversity in Living World
- The Living World
- Biological Classification
- Plant Kingdom
Structural Organisation in Plants
- Morphology of Flowering Plants
- Anatomy of Flowering Plants
Cell Structure and Function
- Cell: the Unit of Life
- Cell Cycle and Cell Division
Plant Physiology
- Photosynthesis in Higher Plants
- Respiration in Plants
- Plant Growth and Development
Reproduction in Plants
- Sexual Reproduction in Flowering Plants
Genetics
- Principles of Inheritance and Variation
- Molecular Basis of Inheritance
Microbes in Human Welfare
Ecology and Environment
- Organisms and Populations
- Ecosystem
- Biodiversity and Conservation
`;

const NEET_ZOOLOGY = `
Animal Kingdom
Structural Organisation in Animals
Biomolecules
Human Physiology
- Breathing and Exchange of Gases
- Body Fluids and Circulation
- Excretory Products
- Locomotion and Movement
- Neural Control and Coordination
- Chemical Coordination and Integration
Reproduction in Humans
- Human Reproduction
- Reproductive Health
Evolution
Human Health and Disease
Biotechnology and Its Applications
- Principles and Processes
- Biotechnology and its Applications
`;

const JEE_PAPER = paper('jee-main-subject', 'JEE Main, one subject (100)', 100);
const NEET_PAPER = paper('neet-ug-subject', 'NEET UG, one subject (180)', 180);

export const STARTER_TEMPLATES = [
  {
    id: 'jee-main',
    name: 'JEE Main 2027',
    about: 'The full Paper 1 syllabus: Physics, Chemistry and Maths, with 54 units broken into topics.',
    check: 'Compare it with the syllabus PDF on jeemain.nta.nic.in before you rely on it.',
    updated: '2027-01-01',
    term: { name: 'JEE Main 2027', kind: 'pct', target: 75 },
    schemes: [JEE_PAPER],
    subjects: [
      { name: 'Physics', hue: 3, credits: null, schemeId: JEE_PAPER.id, chapters: JEE_PHYSICS.trim() },
      { name: 'Chemistry', hue: 2, credits: null, schemeId: JEE_PAPER.id, chapters: JEE_CHEMISTRY.trim() },
      { name: 'Mathematics', hue: 0, credits: null, schemeId: JEE_PAPER.id, chapters: JEE_MATHS.trim() },
    ],
  },
  {
    id: 'neet-ug',
    name: 'NEET UG 2027',
    about: 'Physics, Chemistry, Botany and Zoology, based on the 2026 syllabus. We found no separate 2027 syllabus on 1 January 2027.',
    check: 'Compare it with the syllabus on neet.nta.nic.in, and look for a 2027 notice, before you rely on it.',
    updated: '2027-01-01',
    term: { name: 'NEET UG 2027', kind: 'pct', target: 85 },
    schemes: [NEET_PAPER],
    subjects: [
      { name: 'Physics', hue: 3, credits: null, schemeId: NEET_PAPER.id, chapters: NEET_PHYSICS.trim() },
      { name: 'Chemistry', hue: 2, credits: null, schemeId: NEET_PAPER.id, chapters: NEET_CHEMISTRY.trim() },
      { name: 'Botany', hue: 4, credits: null, schemeId: NEET_PAPER.id, chapters: NEET_BOTANY.trim() },
      { name: 'Zoology', hue: 1, credits: null, schemeId: NEET_PAPER.id, chapters: NEET_ZOOLOGY.trim() },
    ],
  },
  ...CBSE_TEMPLATES,
  ...GATE_TEMPLATES,
  ...CA_TEMPLATES,
];
