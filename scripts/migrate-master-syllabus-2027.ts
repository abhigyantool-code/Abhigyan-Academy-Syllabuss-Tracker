import { getPbClient } from '../src/lib/pb';

interface PdfTopic {
  subject: string;
  chapter: string;
  subtopic: string;
  exams: ('NDA' | 'CDS' | 'AFCAT')[];
}

const BIOLOGY: PdfTopic[] = [
  { subject: 'Biology', chapter: 'Introduction and Strategy', subtopic: 'Introduction and Strategy', exams: ['CDS'] },
  { subject: 'Biology', chapter: 'Cell', subtopic: 'Introduction to Cell', exams: ['NDA', 'CDS', 'AFCAT'] },
  { subject: 'Biology', chapter: 'Cell', subtopic: 'Eukaryotic Cell', exams: ['NDA', 'CDS', 'AFCAT'] },
  { subject: 'Biology', chapter: 'Cell', subtopic: 'Prokaryotic Cell', exams: ['NDA', 'CDS', 'AFCAT'] },
  { subject: 'Biology', chapter: 'DNA and RNA, Virus', subtopic: 'DNA and RNA, Virus', exams: ['CDS'] },
  { subject: 'Biology', chapter: 'Animal Tissues', subtopic: 'Animal Tissues', exams: ['NDA', 'CDS', 'AFCAT'] },
  { subject: 'Biology', chapter: 'Animal Tissues', subtopic: 'Connective Tissue', exams: ['NDA', 'CDS', 'AFCAT'] },
  { subject: 'Biology', chapter: 'Skeletal System', subtopic: 'Skeletal System', exams: ['CDS'] },
  { subject: 'Biology', chapter: 'Plant Tissues', subtopic: 'Meristematic Tissue', exams: ['NDA', 'CDS', 'AFCAT'] },
  { subject: 'Biology', chapter: 'Plant Tissues', subtopic: 'Permanent Tissue', exams: ['NDA', 'CDS', 'AFCAT'] },
  { subject: 'Biology', chapter: 'Life Processes', subtopic: 'Nutrition and Digestion', exams: ['NDA', 'CDS', 'AFCAT'] },
  { subject: 'Biology', chapter: 'Life Processes', subtopic: 'Respiration', exams: ['NDA', 'CDS', 'AFCAT'] },
  { subject: 'Biology', chapter: 'Life Processes', subtopic: 'Transportation', exams: ['NDA', 'CDS', 'AFCAT'] },
  { subject: 'Biology', chapter: 'Life Processes', subtopic: 'Excretion', exams: ['NDA', 'CDS', 'AFCAT'] },
  { subject: 'Biology', chapter: 'Control and Coordination', subtopic: 'Control and Coordination in Animals (Humans)', exams: ['NDA', 'CDS'] },
  { subject: 'Biology', chapter: 'Control and Coordination', subtopic: 'Control and Coordination in Plants', exams: ['NDA', 'CDS'] },
  { subject: 'Biology', chapter: 'The Eye', subtopic: 'The Eye', exams: ['CDS'] },
  { subject: 'Biology', chapter: 'Reproduction', subtopic: 'Reproduction - Introduction', exams: ['NDA', 'CDS', 'AFCAT'] },
  { subject: 'Biology', chapter: 'Reproduction', subtopic: 'Sexual Reproduction in Flowering Plants', exams: ['NDA', 'CDS', 'AFCAT'] },
  { subject: 'Biology', chapter: 'Reproduction', subtopic: 'Human Reproduction', exams: ['NDA', 'CDS', 'AFCAT'] },
  { subject: 'Biology', chapter: 'Genetics', subtopic: 'Genetics (Heredity)', exams: ['NDA', 'CDS', 'AFCAT'] },
  { subject: 'Biology', chapter: 'Human Health and Diseases', subtopic: 'Human Health and Diseases', exams: ['NDA', 'CDS'] },
  { subject: 'Biology', chapter: 'Important Vitamins and Minerals', subtopic: 'Important Vitamins and Minerals', exams: ['NDA'] },
  { subject: 'Biology', chapter: 'Balanced Diet', subtopic: 'Balanced Diet', exams: ['CDS'] },
  { subject: 'Biology', chapter: 'Ecology and Environment', subtopic: 'Ecology and Environment', exams: ['CDS'] },
  { subject: 'Biology', chapter: 'Diversity in Organisms', subtopic: 'Diversity in Organisms', exams: ['NDA', 'CDS'] },
];

const CHEMISTRY: PdfTopic[] = [
  { subject: 'Chemistry', chapter: 'Introduction', subtopic: 'Introduction', exams: ['NDA'] },
  { subject: 'Chemistry', chapter: 'Changes and Its Types', subtopic: 'Changes and Its Types', exams: ['CDS'] },
  { subject: 'Chemistry', chapter: 'Physical Classification of Matter', subtopic: 'Physical Classification of Matter', exams: ['NDA', 'CDS'] },
  { subject: 'Chemistry', chapter: 'Elements, Compounds and Mixtures', subtopic: 'Elements, Compounds and Mixtures', exams: ['NDA', 'CDS'] },
  { subject: 'Chemistry', chapter: 'Separation Techniques', subtopic: 'Separation Techniques', exams: ['CDS'] },
  { subject: 'Chemistry', chapter: 'Structure of Atom', subtopic: 'Discovery of Subatomic Particles', exams: ['NDA', 'CDS', 'AFCAT'] },
  { subject: 'Chemistry', chapter: 'Structure of Atom', subtopic: 'Bohr Model', exams: ['NDA', 'CDS', 'AFCAT'] },
  { subject: 'Chemistry', chapter: 'Structure of Atom', subtopic: 'Quantum Mechanical Model', exams: ['NDA', 'CDS', 'AFCAT'] },
  { subject: 'Chemistry', chapter: 'Structure of Atom', subtopic: 'Electronic Configuration', exams: ['NDA', 'CDS', 'AFCAT'] },
  { subject: 'Chemistry', chapter: 'Periodic Table', subtopic: 'Periodic Table', exams: ['NDA', 'CDS'] },
  { subject: 'Chemistry', chapter: 'Chemical Bonding', subtopic: 'Chemical Bonding', exams: ['NDA', 'CDS'] },
  { subject: 'Chemistry', chapter: 'Acids, Bases and Salts', subtopic: 'Acids, Bases and Salts', exams: ['NDA', 'CDS', 'AFCAT'] },
  { subject: 'Chemistry', chapter: 'Metals and Non Metals', subtopic: 'Metals and Non Metals', exams: ['NDA', 'CDS', 'AFCAT'] },
  { subject: 'Chemistry', chapter: 'The Iso Species', subtopic: 'The Iso Species', exams: ['NDA', 'CDS'] },
  { subject: 'Chemistry', chapter: 'Carbon and Organic Chemistry', subtopic: 'Carbon (Organic Chemistry)', exams: ['NDA', 'CDS', 'AFCAT'] },
  { subject: 'Chemistry', chapter: 'IUPAC Nomenclature', subtopic: 'IUPAC Nomenclature', exams: ['NDA', 'CDS'] },
  { subject: 'Chemistry', chapter: 'Types of Reactions', subtopic: 'Types of Reactions', exams: ['NDA', 'CDS', 'AFCAT'] },
  { subject: 'Chemistry', chapter: 'Important Industrial Preparations', subtopic: 'Important Industrial Preparations', exams: ['NDA', 'CDS'] },
  { subject: 'Chemistry', chapter: 'Corrosion, Water and Types of Hardness', subtopic: 'Corrosion, Water and Types of Hardness', exams: ['NDA', 'CDS'] },
  { subject: 'Chemistry', chapter: 'Mole Concept', subtopic: 'Mole Concept', exams: ['NDA', 'CDS'] },
  { subject: 'Chemistry', chapter: 'Chemistry in Everyday Life', subtopic: 'Chemistry in Everyday Life', exams: ['NDA', 'CDS'] },
];

const PHYSICS: PdfTopic[] = [
  { subject: 'Physics', chapter: 'Introduction', subtopic: 'Introduction', exams: ['NDA'] },
  { subject: 'Physics', chapter: 'Basic Mathematics', subtopic: 'Basic Mathematics', exams: ['NDA'] },
  { subject: 'Physics', chapter: 'Units and Measurements', subtopic: 'Units and Measurements (Errors + Dimensions)', exams: ['NDA', 'CDS'] },
  { subject: 'Physics', chapter: 'Vector', subtopic: 'Vector', exams: ['NDA'] },
  { subject: 'Physics', chapter: 'Motion in Straight Line', subtopic: 'Motion in a Straight Line', exams: ['NDA', 'CDS', 'AFCAT'] },
  { subject: 'Physics', chapter: 'Motion in Straight Line', subtopic: 'Average Velocity and Average Speed', exams: ['NDA', 'CDS', 'AFCAT'] },
  { subject: 'Physics', chapter: 'Motion in Straight Line', subtopic: 'Relative Velocity', exams: ['NDA', 'CDS', 'AFCAT'] },
  { subject: 'Physics', chapter: 'Motion in Straight Line', subtopic: 'Kinematics', exams: ['NDA', 'CDS', 'AFCAT'] },
  { subject: 'Physics', chapter: 'Motion in Plane', subtopic: 'Motion in a Plane', exams: ['NDA'] },
  { subject: 'Physics', chapter: "Newton's Laws of Motion", subtopic: "Newton's Laws of Motion (Force)", exams: ['NDA', 'CDS', 'AFCAT'] },
  { subject: 'Physics', chapter: 'Friction', subtopic: 'Friction', exams: ['NDA'] },
  { subject: 'Physics', chapter: 'Work, Power and Energy', subtopic: 'Work, Power and Energy', exams: ['NDA', 'CDS', 'AFCAT'] },
  { subject: 'Physics', chapter: 'Gravitation', subtopic: 'Gravitation', exams: ['NDA', 'CDS', 'AFCAT'] },
  { subject: 'Physics', chapter: 'Rotation', subtopic: 'Rotational Motion (Basics)', exams: ['NDA', 'CDS'] },
  { subject: 'Physics', chapter: 'Mechanical Properties of Solids', subtopic: 'Mechanical Properties of Solids (Mechanical Properties of Matter)', exams: ['NDA', 'CDS'] },
  { subject: 'Physics', chapter: 'Mechanical Properties of Fluids', subtopic: 'Mechanical Properties of Fluids (Hydrodynamics)', exams: ['NDA', 'CDS'] },
  { subject: 'Physics', chapter: 'Heat and Thermal Properties', subtopic: 'Heat and Thermal Properties', exams: ['NDA', 'CDS'] },
  { subject: 'Physics', chapter: 'Thermodynamics + Kinetic Theory of Gases', subtopic: 'Thermodynamics + Kinetic Theory of Gases', exams: ['NDA', 'CDS'] },
  { subject: 'Physics', chapter: 'Simple Harmonic Motion (SHM)', subtopic: 'Simple Harmonic Motion (SHM)', exams: ['NDA'] },
  { subject: 'Physics', chapter: 'Waves and Sound', subtopic: 'Waves and Sound', exams: ['NDA', 'CDS', 'AFCAT'] },
  { subject: 'Physics', chapter: 'Electrostatics', subtopic: 'Electrostatics', exams: ['NDA'] },
  { subject: 'Physics', chapter: 'Current Electricity', subtopic: 'Current Electricity (Electricity)', exams: ['NDA', 'CDS', 'AFCAT'] },
  { subject: 'Physics', chapter: 'Magnetism and Moving Charges', subtopic: 'Magnetism and Moving Charges', exams: ['NDA', 'CDS'] },
  { subject: 'Physics', chapter: 'Electromagnetic Induction (EMI) + AC', subtopic: 'Electromagnetic Induction (EMI) + AC', exams: ['NDA'] },
  { subject: 'Physics', chapter: 'Light', subtopic: 'Ray Optics + Wave Optics (Light)', exams: ['NDA', 'CDS', 'AFCAT'] },
  { subject: 'Physics', chapter: 'Modern Physics', subtopic: 'Modern Physics', exams: ['NDA'] },
  { subject: 'Physics', chapter: 'Semiconductor Electronics', subtopic: 'Semiconductor Electronics', exams: ['NDA'] },
];

const HISTORY: PdfTopic[] = [
  { subject: 'History', chapter: 'Ancient India', subtopic: 'Introduction to History and Paleolithic Period', exams: ['NDA', 'CDS'] },
  { subject: 'History', chapter: 'Ancient India', subtopic: 'Origin of Human', exams: ['NDA'] },
  { subject: 'History', chapter: 'Ancient India', subtopic: 'Mesolithic Period to Chalcolithic Period', exams: ['CDS'] },
  { subject: 'History', chapter: 'Ancient India', subtopic: 'Indus Valley (Harappan) Civilization - Society, Economy and Polity', exams: ['NDA', 'CDS', 'AFCAT'] },
  { subject: 'History', chapter: 'Ancient India', subtopic: 'Indus Valley (Harappan) Civilization - Culture, Decline and Advent of Aryans', exams: ['NDA', 'CDS', 'AFCAT'] },
  { subject: 'History', chapter: 'Ancient India', subtopic: 'Early Vedic Period', exams: ['NDA', 'CDS', 'AFCAT'] },
  { subject: 'History', chapter: 'Ancient India', subtopic: 'Later Vedic Phase', exams: ['NDA', 'CDS', 'AFCAT'] },
  { subject: 'History', chapter: 'Ancient India', subtopic: 'Religious Movements - Ajivikas, Jainism and Buddhism', exams: ['NDA', 'CDS', 'AFCAT'] },
  { subject: 'History', chapter: 'Ancient India', subtopic: 'Rise of Mahajanapadas and Magadha', exams: ['NDA', 'CDS', 'AFCAT'] },
  { subject: 'History', chapter: 'Ancient India', subtopic: 'Foreign Invasions (Invasion of Alexander)', exams: ['NDA', 'AFCAT'] },
  { subject: 'History', chapter: 'Ancient India', subtopic: 'Mauryan Empire', exams: ['NDA', 'CDS', 'AFCAT'] },
  { subject: 'History', chapter: 'Ancient India', subtopic: 'Post-Mauryan Age', exams: ['NDA', 'CDS', 'AFCAT'] },
  { subject: 'History', chapter: 'Ancient India', subtopic: 'Sangam Age (South India)', exams: ['NDA', 'CDS'] },
  { subject: 'History', chapter: 'Ancient India', subtopic: 'Gupta Empire', exams: ['NDA', 'CDS', 'AFCAT'] },
  { subject: 'History', chapter: 'Ancient India', subtopic: 'Harsha and His Times', exams: ['CDS'] },
  { subject: 'History', chapter: 'Ancient India', subtopic: 'Post-Gupta Age', exams: ['NDA', 'AFCAT'] },
  { subject: 'History', chapter: 'Medieval India', subtopic: 'Brahmanisation in Peninsular India (Pallavas and Chalukyas)', exams: ['CDS'] },
  { subject: 'History', chapter: 'Medieval India', subtopic: 'Rajput Period', exams: ['NDA', 'CDS'] },
  { subject: 'History', chapter: 'Medieval India', subtopic: 'Chola Empire (South India)', exams: ['NDA', 'CDS'] },
  { subject: 'History', chapter: 'Medieval India', subtopic: 'Rise of Islamic Rule in India', exams: ['CDS'] },
  { subject: 'History', chapter: 'Medieval India', subtopic: 'Delhi Sultanate', exams: ['NDA', 'CDS', 'AFCAT'] },
  { subject: 'History', chapter: 'Medieval India', subtopic: 'Vijayanagara Empire and Bahmani Kingdom', exams: ['NDA', 'CDS'] },
  { subject: 'History', chapter: 'Medieval India', subtopic: 'Bhakti Movement', exams: ['NDA', 'CDS'] },
  { subject: 'History', chapter: 'Medieval India', subtopic: 'Sufi Movement', exams: ['NDA', 'CDS'] },
  { subject: 'History', chapter: 'Medieval India', subtopic: 'Rise of the Mughals (Babur to Humayun)', exams: ['NDA', 'CDS', 'AFCAT'] },
  { subject: 'History', chapter: 'Medieval India', subtopic: 'Consolidation of Mughal Empire - Age of Akbar', exams: ['NDA', 'CDS', 'AFCAT'] },
  { subject: 'History', chapter: 'Medieval India', subtopic: 'Mughal Empire Under Jahangir to Aurangzeb', exams: ['NDA', 'CDS', 'AFCAT'] },
  { subject: 'History', chapter: 'Medieval India', subtopic: 'Society, Administration, Art and Culture of Mughal Empire', exams: ['CDS'] },
  { subject: 'History', chapter: 'Medieval India', subtopic: 'Decline of Mughal Empire and Later Mughals', exams: ['NDA', 'CDS', 'AFCAT'] },
  { subject: 'History', chapter: 'Medieval India', subtopic: 'Rise of the Maratha Empire under Shivaji', exams: ['NDA', 'CDS'] },
  { subject: 'History', chapter: 'Medieval India', subtopic: 'Peshwas and Third Battle of Panipat', exams: ['NDA', 'CDS'] },
  { subject: 'History', chapter: 'Medieval India', subtopic: 'Other Kingdoms of the Post-Mughal Period', exams: ['AFCAT'] },
  { subject: 'History', chapter: 'Modern India', subtopic: 'Arrival of Europeans and Rise of the British Empire', exams: ['NDA', 'CDS', 'AFCAT'] },
  { subject: 'History', chapter: 'Modern India', subtopic: 'British Conquest and Expansion of British Dominion in India', exams: ['NDA', 'CDS'] },
  { subject: 'History', chapter: 'Modern India', subtopic: 'British Policies and Measures Pre-1857', exams: ['NDA', 'CDS'] },
  { subject: 'History', chapter: 'Modern India', subtopic: 'Early Revolts and Resistance Against British Rule', exams: ['NDA', 'CDS'] },
  { subject: 'History', chapter: 'Modern India', subtopic: 'Indian Renaissance', exams: ['NDA', 'CDS'] },
  { subject: 'History', chapter: 'Modern India', subtopic: 'The Revolt of 1857', exams: ['NDA', 'CDS', 'AFCAT'] },
  { subject: 'History', chapter: 'Modern India', subtopic: 'Crown Rule and Constitutional Changes Post-1857', exams: ['NDA', 'CDS'] },
  { subject: 'History', chapter: 'Modern India', subtopic: 'National Movement - Early Phase (Political Organisations, INC, 1905-1919)', exams: ['NDA', 'CDS', 'AFCAT'] },
  { subject: 'History', chapter: 'Modern India', subtopic: 'Gandhian Mass Movements', exams: ['NDA', 'CDS', 'AFCAT'] },
  { subject: 'History', chapter: 'Modern India', subtopic: 'Revolutionary Movements - Second Phase', exams: ['CDS', 'AFCAT'] },
  { subject: 'History', chapter: 'Modern India', subtopic: 'India Towards Independence (1935-1947)', exams: ['NDA', 'CDS', 'AFCAT'] },
  { subject: 'History', chapter: 'Post Independence', subtopic: 'India After Independence', exams: ['CDS'] },
  { subject: 'History', chapter: 'World History', subtopic: 'World History', exams: ['NDA'] },
];

const GEOGRAPHY: PdfTopic[] = [
  { subject: 'Geography', chapter: 'Introduction', subtopic: 'Introduction of Geography and Syllabus', exams: ['NDA'] },
  { subject: 'Geography', chapter: 'Universe and Cosmology', subtopic: 'Universe', exams: ['NDA', 'CDS', 'AFCAT'] },
  { subject: 'Geography', chapter: 'Universe and Cosmology', subtopic: 'Solar System', exams: ['NDA', 'CDS', 'AFCAT'] },
  { subject: 'Geography', chapter: 'Our Earth', subtopic: 'Earth, Latitude and Longitude', exams: ['NDA', 'CDS', 'AFCAT'] },
  { subject: 'Geography', chapter: 'Interior of the Earth', subtopic: 'Interior of the Earth', exams: ['NDA', 'CDS', 'AFCAT'] },
  { subject: 'Geography', chapter: 'Interior of the Earth', subtopic: 'Formation of Continents and Rocks', exams: ['NDA', 'CDS', 'AFCAT'] },
  { subject: 'Geography', chapter: 'Plate Tectonics', subtopic: 'Plate Tectonic Theory', exams: ['NDA', 'CDS'] },
  { subject: 'Geography', chapter: 'Geomorphic Processes', subtopic: 'Geomorphic Processes (Endogenetic and Exogenetic)', exams: ['NDA', 'CDS'] },
  { subject: 'Geography', chapter: 'Geomorphic Processes', subtopic: 'Exogenic Forces and Landforms', exams: ['NDA', 'CDS'] },
  { subject: 'Geography', chapter: 'Geomorphic Processes', subtopic: 'Formation of Mountains, Plateaus and Plains', exams: ['NDA', 'CDS'] },
  { subject: 'Geography', chapter: 'Volcanoes, Earthquakes and Tsunami', subtopic: 'Volcanoes, Earthquakes and Tsunami', exams: ['NDA', 'CDS', 'AFCAT'] },
  { subject: 'Geography', chapter: 'Atmosphere', subtopic: 'Composition and Structure of Atmosphere', exams: ['NDA', 'CDS', 'AFCAT'] },
  { subject: 'Geography', chapter: 'Atmosphere', subtopic: 'Insolation, Temperature and Atmospheric Pressure', exams: ['NDA', 'CDS', 'AFCAT'] },
  { subject: 'Geography', chapter: 'Atmosphere', subtopic: 'Pressure Belts and Winds', exams: ['NDA', 'CDS', 'AFCAT'] },
  { subject: 'Geography', chapter: 'Atmosphere', subtopic: 'Humidity, Condensation, Precipitation and Clouds', exams: ['NDA', 'CDS', 'AFCAT'] },
  { subject: 'Geography', chapter: 'Atmosphere', subtopic: 'Jet Stream and Cyclones', exams: ['NDA', 'CDS', 'AFCAT'] },
  { subject: 'Geography', chapter: 'Atmosphere', subtopic: 'Climate and Weather', exams: ['NDA', 'CDS', 'AFCAT'] },
  { subject: 'Geography', chapter: 'World Climatic Regions', subtopic: 'World Climatic Regions (China Type to Tundra Type)', exams: ['CDS'] },
  { subject: 'Geography', chapter: 'Oceanography', subtopic: 'Ocean and Ocean Relief Features (Deep Sea Features)', exams: ['NDA', 'CDS', 'AFCAT'] },
  { subject: 'Geography', chapter: 'Oceanography', subtopic: 'Ocean Water Properties and Temperature', exams: ['NDA', 'CDS', 'AFCAT'] },
  { subject: 'Geography', chapter: 'Oceanography', subtopic: 'Waves, Currents and Tides', exams: ['NDA', 'CDS', 'AFCAT'] },
  { subject: 'Geography', chapter: 'Oceanography', subtopic: 'Other Water Bodies and Formations', exams: ['NDA', 'CDS', 'AFCAT'] },
  { subject: 'Geography', chapter: 'Continents and World Geography', subtopic: 'World Facts About Continents', exams: ['NDA', 'AFCAT'] },
  { subject: 'Geography', chapter: 'Continents and World Geography', subtopic: 'World Geography', exams: ['CDS'] },
  { subject: 'Geography', chapter: 'Bio-Geography', subtopic: 'Soil, Natural Vegetation and Types', exams: ['NDA'] },
  { subject: 'Geography', chapter: 'Physiography of India', subtopic: 'Physical Features of India', exams: ['NDA', 'CDS', 'AFCAT'] },
  { subject: 'Geography', chapter: 'Physiography of India', subtopic: 'Indian Mountains (Himalaya and Northern Plain)', exams: ['NDA', 'CDS', 'AFCAT'] },
  { subject: 'Geography', chapter: 'Physiography of India', subtopic: 'Indian Plateau and Coastal Regions (Peninsular India, Ghats)', exams: ['NDA', 'CDS', 'AFCAT'] },
  { subject: 'Geography', chapter: 'Physiography of India', subtopic: 'Plainland, Desert and Islands', exams: ['NDA', 'CDS', 'AFCAT'] },
  { subject: 'Geography', chapter: 'Drainage System', subtopic: 'Drainage System - Northern (Himalayan)', exams: ['NDA', 'CDS', 'AFCAT'] },
  { subject: 'Geography', chapter: 'Drainage System', subtopic: 'Drainage System - Peninsular', exams: ['NDA', 'CDS', 'AFCAT'] },
  { subject: 'Geography', chapter: 'Drainage System', subtopic: 'Rivers of India', exams: ['NDA', 'CDS', 'AFCAT'] },
  { subject: 'Geography', chapter: 'Indian Climate and Monsoon', subtopic: 'Indian Climate and Monsoon', exams: ['NDA', 'AFCAT'] },
  { subject: 'Geography', chapter: 'Vegetation and Forest', subtopic: 'Indian Vegetation and Forest', exams: ['NDA', 'AFCAT'] },
  { subject: 'Geography', chapter: 'Soil of India', subtopic: 'Soil of India', exams: ['NDA', 'CDS', 'AFCAT'] },
  { subject: 'Geography', chapter: 'Agriculture of India', subtopic: 'Agriculture and Crops of India', exams: ['NDA', 'CDS', 'AFCAT'] },
  { subject: 'Geography', chapter: 'Minerals, Energy and Industry', subtopic: 'Minerals, Energy and Industry', exams: ['NDA', 'CDS'] },
  { subject: 'Geography', chapter: 'Transportation', subtopic: 'Transportation', exams: ['NDA'] },
  { subject: 'Geography', chapter: 'Population of India', subtopic: 'Population of India', exams: ['CDS'] },
];

const POLITY: PdfTopic[] = [
  { subject: 'Polity', chapter: 'Introduction and Basics of Polity', subtopic: 'Introduction', exams: ['NDA'] },
  { subject: 'Polity', chapter: 'Introduction and Basics of Polity', subtopic: 'Basics of Polity', exams: ['NDA'] },
  { subject: 'Polity', chapter: 'Constitutional Development', subtopic: 'Constitutional Development (Historical Development of the Constitution)', exams: ['NDA', 'AFCAT'] },
  { subject: 'Polity', chapter: 'Making of the Constitution', subtopic: 'Making of the Indian Constitution', exams: ['NDA', 'CDS'] },
  { subject: 'Polity', chapter: 'Making of the Constitution', subtopic: 'Constituent Assembly and Other Committees', exams: ['NDA', 'CDS'] },
  { subject: 'Polity', chapter: 'Features and Preamble of the Constitution', subtopic: 'Salient Features of the Indian Constitution', exams: ['NDA', 'CDS', 'AFCAT'] },
  { subject: 'Polity', chapter: 'Features and Preamble of the Constitution', subtopic: 'Borrowed Features (Sources of the Constitution)', exams: ['NDA', 'CDS', 'AFCAT'] },
  { subject: 'Polity', chapter: 'Features and Preamble of the Constitution', subtopic: 'Types of Democracy', exams: ['NDA', 'CDS', 'AFCAT'] },
  { subject: 'Polity', chapter: 'Features and Preamble of the Constitution', subtopic: 'Preamble', exams: ['NDA', 'CDS', 'AFCAT'] },
  { subject: 'Polity', chapter: 'Parts and Schedules of the Constitution', subtopic: 'Parts and Schedules of the Indian Constitution', exams: ['CDS', 'AFCAT'] },
  { subject: 'Polity', chapter: 'Union and Its Territory', subtopic: 'Union and Its Territory', exams: ['NDA', 'CDS', 'AFCAT'] },
  { subject: 'Polity', chapter: 'Citizenship', subtopic: 'Citizenship', exams: ['NDA', 'CDS', 'AFCAT'] },
  { subject: 'Polity', chapter: 'Fundamental Rights', subtopic: 'Fundamental Rights', exams: ['NDA', 'CDS', 'AFCAT'] },
  { subject: 'Polity', chapter: 'Fundamental Rights', subtopic: 'Writs', exams: ['NDA', 'CDS', 'AFCAT'] },
  { subject: 'Polity', chapter: 'Directive Principles of State Policy', subtopic: 'Directive Principles of State Policy (DPSP)', exams: ['NDA', 'CDS', 'AFCAT'] },
  { subject: 'Polity', chapter: 'Fundamental Duties', subtopic: 'Fundamental Duties', exams: ['NDA', 'CDS', 'AFCAT'] },
  { subject: 'Polity', chapter: 'Parliament', subtopic: 'Parliament', exams: ['NDA', 'CDS', 'AFCAT'] },
  { subject: 'Polity', chapter: 'Parliament', subtopic: 'Parliamentary Process', exams: ['NDA', 'CDS', 'AFCAT'] },
  { subject: 'Polity', chapter: 'Parliament', subtopic: 'Budget', exams: ['NDA', 'CDS', 'AFCAT'] },
  { subject: 'Polity', chapter: 'President', subtopic: 'President', exams: ['NDA', 'CDS', 'AFCAT'] },
  { subject: 'Polity', chapter: 'Vice President', subtopic: 'Vice President', exams: ['NDA', 'CDS', 'AFCAT'] },
  { subject: 'Polity', chapter: 'Governor', subtopic: 'Governor', exams: ['NDA', 'CDS', 'AFCAT'] },
  { subject: 'Polity', chapter: 'Prime Minister and Chief Minister', subtopic: 'Prime Minister and Chief Minister', exams: ['AFCAT'] },
  { subject: 'Polity', chapter: 'State Legislature', subtopic: 'State Legislature', exams: ['NDA', 'CDS', 'AFCAT'] },
  { subject: 'Polity', chapter: 'Centre-State Relations', subtopic: 'Centre-State Relations', exams: ['CDS', 'AFCAT'] },
  { subject: 'Polity', chapter: 'Judiciary', subtopic: 'Supreme Court', exams: ['NDA', 'CDS', 'AFCAT'] },
  { subject: 'Polity', chapter: 'Judiciary', subtopic: 'High Court', exams: ['NDA', 'CDS', 'AFCAT'] },
  { subject: 'Polity', chapter: 'Emergency', subtopic: 'Emergency and Provisions', exams: ['NDA', 'CDS'] },
  { subject: 'Polity', chapter: 'Local Self Government', subtopic: 'Panchayat and Municipalities', exams: ['NDA', 'CDS', 'AFCAT'] },
  { subject: 'Polity', chapter: 'Constitutional and Non-Constitutional Bodies', subtopic: 'Constitutional Bodies', exams: ['NDA', 'CDS', 'AFCAT'] },
  { subject: 'Polity', chapter: 'Constitutional and Non-Constitutional Bodies', subtopic: 'CAG and Attorney General of India (AGI)', exams: ['NDA', 'CDS', 'AFCAT'] },
  { subject: 'Polity', chapter: 'Constitutional and Non-Constitutional Bodies', subtopic: 'Election System in India', exams: ['NDA', 'CDS', 'AFCAT'] },
  { subject: 'Polity', chapter: 'Constitutional Amendments', subtopic: 'Process of Constitutional Amendments', exams: ['NDA', 'CDS', 'AFCAT'] },
  { subject: 'Polity', chapter: 'Constitutional Amendments', subtopic: 'Important Amendments', exams: ['NDA', 'CDS', 'AFCAT'] },
  { subject: 'Polity', chapter: 'Important Judgments and Cases', subtopic: 'Important Judgments and Cases', exams: ['CDS'] },
  { subject: 'Polity', chapter: 'CrPC and IPC', subtopic: 'CrPC and IPC', exams: ['CDS'] },
  { subject: 'Polity', chapter: 'Miscellaneous', subtopic: 'Miscellaneous', exams: ['NDA'] },
];

const ECONOMICS: PdfTopic[] = [
  { subject: 'Economics', chapter: 'Basics of Economics', subtopic: 'Basics of Economics', exams: ['NDA', 'CDS', 'AFCAT'] },
  { subject: 'Economics', chapter: 'Types of Economy', subtopic: 'Capitalist, Socialist and Mixed Economy', exams: ['NDA', 'CDS'] },
  { subject: 'Economics', chapter: 'Planning in India', subtopic: 'Planning Before Independence', exams: ['CDS'] },
  { subject: 'Economics', chapter: 'Planning in India', subtopic: 'Five Year Plans', exams: ['NDA', 'CDS'] },
  { subject: 'Economics', chapter: 'Planning in India', subtopic: 'Events During Five Year Plans', exams: ['CDS'] },
  { subject: 'Economics', chapter: 'National Income', subtopic: 'Origin and Basics of National Income', exams: ['CDS'] },
  { subject: 'Economics', chapter: 'National Income', subtopic: 'Indices and Calculation', exams: ['CDS'] },
  { subject: 'Economics', chapter: 'Money', subtopic: 'Development of Money', exams: ['NDA', 'CDS'] },
  { subject: 'Economics', chapter: 'Money', subtopic: 'Money Supply', exams: ['NDA', 'CDS'] },
  { subject: 'Economics', chapter: 'Banking', subtopic: 'History of Banks', exams: ['NDA', 'CDS'] },
  { subject: 'Economics', chapter: 'Banking', subtopic: 'Developments and Classification of Banks', exams: ['NDA', 'CDS'] },
  { subject: 'Economics', chapter: 'Banking', subtopic: 'Concepts Used in Banking', exams: ['NDA', 'CDS'] },
  { subject: 'Economics', chapter: 'Inflation', subtopic: 'Basics of Inflation', exams: ['CDS'] },
  { subject: 'Economics', chapter: 'Inflation', subtopic: 'Calculation and Indices', exams: ['CDS'] },
  { subject: 'Economics', chapter: 'Monetary Policy', subtopic: 'MPC and Its Functioning', exams: ['CDS'] },
  { subject: 'Economics', chapter: 'Monetary Policy', subtopic: 'Tools of Monetary Policy', exams: ['CDS'] },
  { subject: 'Economics', chapter: 'Fiscal Policy', subtopic: 'Basics of Budget', exams: ['NDA', 'CDS'] },
  { subject: 'Economics', chapter: 'Fiscal Policy', subtopic: 'Budget (Current Budget)', exams: ['NDA', 'CDS'] },
  { subject: 'Economics', chapter: 'Fiscal Policy', subtopic: 'Taxation', exams: ['NDA', 'CDS'] },
  { subject: 'Economics', chapter: 'Fiscal Policy', subtopic: 'GST', exams: ['NDA', 'CDS'] },
  { subject: 'Economics', chapter: 'International Trade', subtopic: 'Balance of Payment', exams: ['CDS'] },
  { subject: 'Economics', chapter: 'International Trade', subtopic: 'Forex Reserve', exams: ['CDS'] },
  { subject: 'Economics', chapter: 'International Trade', subtopic: 'Exchange Rate Mechanism', exams: ['CDS'] },
  { subject: 'Economics', chapter: 'International Institutions', subtopic: 'International Institutions', exams: ['NDA'] },
  { subject: 'Economics', chapter: 'Poverty', subtopic: 'Poverty', exams: ['CDS'] },
  { subject: 'Economics', chapter: 'Unemployment', subtopic: 'Unemployment', exams: ['CDS'] },
  { subject: 'Economics', chapter: 'Financial Market', subtopic: 'Financial Market', exams: ['CDS'] },
  { subject: 'Economics', chapter: 'Micro Economics', subtopic: 'Market', exams: ['CDS'] },
  { subject: 'Economics', chapter: 'Micro Economics', subtopic: 'Micro Economics Concepts', exams: ['CDS'] },
  { subject: 'Economics', chapter: 'Economic Survey', subtopic: 'Economic Survey', exams: ['CDS'] },
];

const ENGLISH_NDA: PdfTopic[] = [
  { subject: 'English', chapter: 'All about NDA Exam', subtopic: 'All about NDA Exam', exams: ['NDA'] },
  { subject: 'English', chapter: 'Noun', subtopic: 'Noun', exams: ['NDA'] },
  { subject: 'English', chapter: 'Pronoun', subtopic: 'Pronoun', exams: ['NDA'] },
  { subject: 'English', chapter: 'Conjunction', subtopic: 'Conjunction', exams: ['NDA'] },
  { subject: 'English', chapter: 'Adjective', subtopic: 'Adjective', exams: ['NDA'] },
  { subject: 'English', chapter: 'Adverb', subtopic: 'Adverb', exams: ['NDA'] },
  { subject: 'English', chapter: 'Preposition', subtopic: 'Preposition', exams: ['NDA'] },
  { subject: 'English', chapter: 'Fixed Preposition', subtopic: 'Fixed Preposition', exams: ['NDA'] },
  { subject: 'English', chapter: 'Articles', subtopic: 'Articles', exams: ['NDA'] },
  { subject: 'English', chapter: 'Sentence Arrangement', subtopic: 'Sentence Arrangement', exams: ['NDA'] },
  { subject: 'English', chapter: 'Verb', subtopic: 'Verb', exams: ['NDA'] },
  { subject: 'English', chapter: 'Tense', subtopic: 'Tense', exams: ['NDA'] },
  { subject: 'English', chapter: 'Conditional Sentences', subtopic: 'Conditional Sentences', exams: ['NDA'] },
  { subject: 'English', chapter: 'Question Tag', subtopic: 'Question Tag', exams: ['NDA'] },
  { subject: 'English', chapter: 'Voice', subtopic: 'Voice', exams: ['NDA'] },
  { subject: 'English', chapter: 'Narration', subtopic: 'Narration', exams: ['NDA'] },
  { subject: 'English', chapter: 'Modals', subtopic: 'Modals', exams: ['NDA'] },
  { subject: 'English', chapter: 'Passage', subtopic: 'Passage', exams: ['NDA'] },
  { subject: 'English', chapter: 'Cloze Test', subtopic: 'Cloze Test', exams: ['NDA'] },
  { subject: 'English', chapter: 'Previous Year Questions', subtopic: 'Previous Year Questions', exams: ['NDA'] },
  { subject: 'English', chapter: 'Vocabulary', subtopic: 'Vocabulary', exams: ['NDA'] },
  { subject: 'English', chapter: 'Idioms and Phrases', subtopic: 'Idioms and Phrases', exams: ['NDA'] },
  { subject: 'English', chapter: 'Homophones', subtopic: 'Homophones', exams: ['NDA'] },
  { subject: 'English', chapter: 'Important Miscellaneous Questions', subtopic: 'Important Miscellaneous Questions', exams: ['NDA'] },
];

const ENGLISH_CDS_AFCAT: PdfTopic[] = [
  { subject: 'English', chapter: 'Exam Overview', subtopic: 'Syllabus and Selection Strategy (All about the Exam)', exams: ['CDS', 'AFCAT'] },
  { subject: 'English', chapter: 'Basics of English Grammar', subtopic: 'Basics of English Grammar', exams: ['CDS'] },
  { subject: 'English', chapter: 'Parts of Speech', subtopic: 'Noun', exams: ['CDS', 'AFCAT'] },
  { subject: 'English', chapter: 'Parts of Speech', subtopic: 'Pronoun', exams: ['CDS', 'AFCAT'] },
  { subject: 'English', chapter: 'Parts of Speech', subtopic: 'Adjective', exams: ['CDS', 'AFCAT'] },
  { subject: 'English', chapter: 'Parts of Speech', subtopic: 'Adverb', exams: ['CDS', 'AFCAT'] },
  { subject: 'English', chapter: 'Parts of Speech', subtopic: 'Articles', exams: ['CDS', 'AFCAT'] },
  { subject: 'English', chapter: 'Parts of Speech', subtopic: 'Preposition (Omission and Concepts)', exams: ['CDS', 'AFCAT'] },
  { subject: 'English', chapter: 'Parts of Speech', subtopic: 'Conjunction', exams: ['CDS', 'AFCAT'] },
  { subject: 'English', chapter: 'Parts of Speech', subtopic: 'Verb', exams: ['AFCAT'] },
  { subject: 'English', chapter: 'Parts of Speech', subtopic: 'Identification of Parts of Speech', exams: ['CDS'] },
  { subject: 'English', chapter: 'Subject Verb Agreement', subtopic: 'Subject Verb Agreement', exams: ['CDS', 'AFCAT'] },
  { subject: 'English', chapter: 'Verb Forms and Sentence Structure', subtopic: 'Tense', exams: ['CDS', 'AFCAT'] },
  { subject: 'English', chapter: 'Verb Forms and Sentence Structure', subtopic: 'Modals', exams: ['CDS'] },
  { subject: 'English', chapter: 'Verb Forms and Sentence Structure', subtopic: 'Conditionals', exams: ['CDS'] },
  { subject: 'English', chapter: 'Verb Forms and Sentence Structure', subtopic: 'Non-Finites', exams: ['CDS'] },
  { subject: 'English', chapter: 'Verb Forms and Sentence Structure', subtopic: 'Inversion', exams: ['CDS'] },
  { subject: 'English', chapter: 'Verb Forms and Sentence Structure', subtopic: 'Question Tags', exams: ['CDS', 'AFCAT'] },
  { subject: 'English', chapter: 'Verb Forms and Sentence Structure', subtopic: 'Voice', exams: ['CDS', 'AFCAT'] },
  { subject: 'English', chapter: 'Verb Forms and Sentence Structure', subtopic: 'Narration', exams: ['CDS', 'AFCAT'] },
  { subject: 'English', chapter: 'Error Detection and Sentence Improvement', subtopic: 'Spotting Errors', exams: ['AFCAT'] },
  { subject: 'English', chapter: 'Error Detection and Sentence Improvement', subtopic: 'Superfluous Use of Words', exams: ['CDS'] },
  { subject: 'English', chapter: 'Error Detection and Sentence Improvement', subtopic: 'Parallelism', exams: ['CDS'] },
  { subject: 'English', chapter: 'Error Detection and Sentence Improvement', subtopic: 'Coordinating Sentences', exams: ['CDS'] },
  { subject: 'English', chapter: 'Error Detection and Sentence Improvement', subtopic: 'Transformation of Sentences', exams: ['AFCAT'] },
  { subject: 'English', chapter: 'Error Detection and Sentence Improvement', subtopic: 'Fillers', exams: ['AFCAT'] },
  { subject: 'English', chapter: 'Sentence Rearrangement', subtopic: 'Sentence Rearrangement (PQRS)', exams: ['CDS', 'AFCAT'] },
  { subject: 'English', chapter: 'Cloze Test', subtopic: 'Cloze Test', exams: ['CDS', 'AFCAT'] },
  { subject: 'English', chapter: 'Reading Comprehension', subtopic: 'Reading Comprehension (Passage)', exams: ['CDS', 'AFCAT'] },
  { subject: 'English', chapter: 'Vocabulary', subtopic: 'Root Words', exams: ['CDS'] },
  { subject: 'English', chapter: 'Vocabulary', subtopic: 'Synonyms', exams: ['CDS'] },
  { subject: 'English', chapter: 'Vocabulary', subtopic: 'Antonyms', exams: ['CDS'] },
  { subject: 'English', chapter: 'Vocabulary', subtopic: 'Foreign Words', exams: ['CDS'] },
  { subject: 'English', chapter: 'Vocabulary', subtopic: 'Words Often Confused', exams: ['CDS'] },
  { subject: 'English', chapter: 'Vocabulary', subtopic: 'One Word Substitution', exams: ['CDS'] },
  { subject: 'English', chapter: 'Vocabulary', subtopic: 'Idioms and Phrases', exams: ['CDS'] },
  { subject: 'English', chapter: 'Vocabulary', subtopic: 'Phrasal Verbs', exams: ['CDS'] },
  { subject: 'English', chapter: 'Vocabulary', subtopic: 'Analogy', exams: ['AFCAT'] },
  { subject: 'English', chapter: 'Vocabulary', subtopic: 'Vocabulary Building', exams: ['AFCAT'] },
];

const REASONING: PdfTopic[] = [
  { subject: 'Reasoning', chapter: 'Introduction', subtopic: 'Introduction', exams: ['AFCAT'] },
  { subject: 'Reasoning', chapter: 'Alphabet Test', subtopic: 'Alphabet Test', exams: ['AFCAT'] },
  { subject: 'Reasoning', chapter: 'Coding Decoding', subtopic: 'Coding Decoding', exams: ['AFCAT'] },
  { subject: 'Reasoning', chapter: 'Analogy', subtopic: 'Analogy', exams: ['AFCAT'] },
  { subject: 'Reasoning', chapter: 'Classification (Odd One Out)', subtopic: 'Classification (Odd One Out)', exams: ['AFCAT'] },
  { subject: 'Reasoning', chapter: 'Number Series', subtopic: 'Number Series', exams: ['AFCAT'] },
  { subject: 'Reasoning', chapter: 'Missing Number in the Figure', subtopic: 'Missing Number in the Figure', exams: ['AFCAT'] },
  { subject: 'Reasoning', chapter: 'Number Sets', subtopic: 'Number Sets', exams: ['AFCAT'] },
  { subject: 'Reasoning', chapter: 'Blood Relation', subtopic: 'Blood Relation', exams: ['AFCAT'] },
  { subject: 'Reasoning', chapter: 'Distance and Direction', subtopic: 'Distance and Direction', exams: ['AFCAT'] },
  { subject: 'Reasoning', chapter: 'Calendar', subtopic: 'Calendar', exams: ['AFCAT'] },
  { subject: 'Reasoning', chapter: 'Syllogism', subtopic: 'Syllogism', exams: ['AFCAT'] },
  { subject: 'Reasoning', chapter: 'Clock', subtopic: 'Clock', exams: ['AFCAT'] },
  { subject: 'Reasoning', chapter: 'Venn Diagram', subtopic: 'Venn Diagram', exams: ['AFCAT'] },
  { subject: 'Reasoning', chapter: 'Cube and Dice', subtopic: 'Cube and Dice', exams: ['AFCAT'] },
  { subject: 'Reasoning', chapter: 'Mathematical Operation', subtopic: 'Mathematical Operation', exams: ['AFCAT'] },
  { subject: 'Reasoning', chapter: 'Figure Series, Figure Analogy and Dot Situation', subtopic: 'Figure Series, Figure Analogy and Dot Situation', exams: ['AFCAT'] },
  { subject: 'Reasoning', chapter: 'Embedded Figure and Figure Completion', subtopic: 'Embedded Figure and Figure Completion', exams: ['AFCAT'] },
  { subject: 'Reasoning', chapter: 'Mirror and Water Image, Paper Folding and Cutting', subtopic: 'Mirror and Water Image, Paper Folding and Cutting', exams: ['AFCAT'] },
  { subject: 'Reasoning', chapter: 'Sitting Arrangement', subtopic: 'Sitting Arrangement', exams: ['AFCAT'] },
];

const ALL_TOPICS: PdfTopic[] = [
  ...BIOLOGY,
  ...CHEMISTRY,
  ...PHYSICS,
  ...HISTORY,
  ...GEOGRAPHY,
  ...POLITY,
  ...ECONOMICS,
  ...ENGLISH_NDA,
  ...ENGLISH_CDS_AFCAT,
  ...REASONING,
];

const SUBJECT_FACULTY: Record<string, string> = {
  Biology: 'j048x54ems8wdwf',    // Pallabi Bhuyan Ma'am
  Chemistry: 'tybqjxh9a99143n',  // Pallavi Ma'am
  Physics: 'o83yeqz16a4xzqh',    // Swapneel Sir
  History: 'mghj22avbn935if',    // Salma Ma'am
  Geography: 'ny4h6pwn8bb3iuq',  // Neelav Sir
  Polity: 'ny4h6pwn8bb3iuq',     // Neelav Sir
  Economics: 'o83yeqz16a4xzqh',  // Swapneel Sir
};

const COURSE_IDS: Record<'NDA' | 'CDS' | 'AFCAT', string> = {
  NDA: 'vf69bcurjevgne6',
  CDS: 'gzpa4qvhv4rhkjx',
  AFCAT: 'te3uwcvkgadx87u',
};

const OTHER_COURSE_IDS = [
  'y55o4n2qm3vte3v', // SSBGD
  'at58guy5dc9iswi', // SSCGD
  'pmd3v7wult7xtej', // AGNIVEER
  'przr1m2ild6o1xg', // MERCHANT_NAVY
];

const OUTDATED_TEACHER_IDS = [
  'n9jzoo6nup8caqb', // Dipyaman Sir
  'nzbm6afzc3lqy1q', // Epsha Ma'am
  'g0rwo664arm9les', // Ashish Sir
  'hg9i3g18r1z9inq', // Dos
];

const BOT_COURSE_ID = '2j6b8pjusevzyqt';
const BOT_TEACHER_ID = 'zu27lc1jtgf4fsv';

async function main() {
  const pb = await getPbClient();

  // 1. Consolidate Other Exams
  console.log('--- 1. Consolidating Other Exams ---');
  const existingCourses = await pb.collection('courses').getFullList();
  let otherExamsCourse = existingCourses.find((c: any) => c.code === 'OTHER_EXAMS' || c.name === 'Other Exams');
  if (!otherExamsCourse) {
    otherExamsCourse = await pb.collection('courses').create({
      name: 'Other Exams',
      code: 'OTHER_EXAMS',
      description: 'Consolidated course for SSB GD, SSC GD, Agniveer, Merchant Navy and other examinations',
      active: true,
    });
    await pb.collection('course_settings').create({
      course: otherExamsCourse!.id,
      target_date: '',
    }).catch(() => {});
    console.log('Created Other Exams course:', otherExamsCourse!.id);
  } else {
    console.log('Using existing Other Exams course:', otherExamsCourse.id);
  }
  const otherExamsCourseId = otherExamsCourse!.id;

  const enrollments = await pb.collection('enrollments').getFullList();
  let migratedEnrollments = 0;
  for (const enr of enrollments) {
    if (OTHER_COURSE_IDS.includes(enr.course)) {
      await pb.collection('enrollments').update(enr.id, { course: otherExamsCourseId });
      migratedEnrollments++;
    }
  }
  console.log('Migrated enrollments to Other Exams:', migratedEnrollments);

  for (const oldCid of OTHER_COURSE_IDS) {
    await pb.collection('courses').update(oldCid, { active: false }).catch(() => {});
  }
  console.log('Deactivated 4 old other-exam courses.');

  // 2. Deactivate outdated teachers
  console.log('--- 2. Updating Teachers ---');
  for (const tid of OUTDATED_TEACHER_IDS) {
    await pb.collection('teachers').update(tid, { active: false });
  }
  console.log('Deactivated 4 outdated teachers (preserving historical records).');

  // 3. Remove old teacher_subjects (except BOT teacher)
  const oldTs = await pb.collection('teacher_subjects').getFullList();
  let deletedTs = 0;
  for (const ts of oldTs) {
    if (ts.teacher !== BOT_TEACHER_ID) {
      await pb.collection('teacher_subjects').delete(ts.id);
      deletedTs++;
    }
  }
  console.log('Removed old teacher_subjects:', deletedTs);

  // 4. Identify referenced topics/subjects in entries & teaching_records
  const entries = await pb.collection('entries').getFullList();
  const teachingRecords = await pb.collection('teaching_records').getFullList();
  const referencedTopicIds = new Set<string>();
  const referencedSubjectIds = new Set<string>();
  for (const e of entries) {
    if (e.topic) referencedTopicIds.add(e.topic);
    if (e.subject) referencedSubjectIds.add(e.subject);
  }
  for (const tr of teachingRecords) {
    if (tr.topic) referencedTopicIds.add(tr.topic);
    if (tr.subject) referencedSubjectIds.add(tr.subject);
  }

  // Delete unreferenced old topics & subjects (excluding BOT course)
  const allSubjects = await pb.collection('subjects').getFullList();
  const botSubjectIds = new Set(allSubjects.filter((s: any) => s.course === BOT_COURSE_ID).map((s: any) => s.id));
  const allTopics = await pb.collection('topics').getFullList();

  let deletedTopics = 0;
  let preservedTopics = 0;
  for (const t of allTopics) {
    if (botSubjectIds.has(t.subject)) continue;
    if (referencedTopicIds.has(t.id)) {
      preservedTopics++;
      continue;
    }
    await pb.collection('topics').delete(t.id);
    deletedTopics++;
  }
  console.log(`Old topics: deleted=${deletedTopics}, preserved (referenced)=${preservedTopics}`);

  let deletedSubjects = 0;
  let preservedSubjects = 0;
  for (const s of allSubjects) {
    if (s.course === BOT_COURSE_ID) continue;
    if (referencedSubjectIds.has(s.id)) {
      preservedSubjects++;
      continue;
    }
    await pb.collection('subjects').delete(s.id).catch(() => { preservedSubjects++; });
    deletedSubjects++;
  }
  console.log(`Old subjects: deleted=${deletedSubjects}, preserved (referenced)=${preservedSubjects}`);

  // 5. Import new subjects, topics, and teacher_subjects per exam
  console.log('--- 3. Importing New Syllabus & Faculty Allocations ---');
  const subjectOrder = ['Biology', 'Chemistry', 'Physics', 'History', 'Geography', 'Polity', 'Economics', 'English', 'Reasoning'];
  let createdSubjects = 0;
  let createdTopics = 0;
  let createdTs = 0;

  for (const exam of ['NDA', 'CDS', 'AFCAT'] as const) {
    const courseId = COURSE_IDS[exam];
    const examTopics = ALL_TOPICS.filter((t) => t.exams.includes(exam));
    const subjectsInExam = subjectOrder.filter((sub) => examTopics.some((t) => t.subject === sub));

    for (let sIdx = 0; sIdx < subjectsInExam.length; sIdx++) {
      const subName = subjectsInExam[sIdx];
      const subRecord = await pb.collection('subjects').create({
        course: courseId,
        name: subName,
        sort_order: sIdx + 1,
      });
      createdSubjects++;

      // Allocate faculty if specified in PDF
      const facultyId = SUBJECT_FACULTY[subName];
      if (facultyId) {
        await pb.collection('teacher_subjects').create({
          teacher: facultyId,
          subject: subRecord.id,
        });
        createdTs++;
      }

      // Create topics for this subject in this exam
      const subTopics = examTopics.filter((t) => t.subject === subName);
      for (let tIdx = 0; tIdx < subTopics.length; tIdx++) {
        const t = subTopics[tIdx];
        const topicName = t.chapter === t.subtopic ? t.subtopic : `${t.chapter} — ${t.subtopic}`;
        await pb.collection('topics').create({
          subject: subRecord.id,
          name: topicName,
          seq_no: tIdx + 1,
          notes: `Chapter: ${t.chapter} | Exams: ${t.exams.join(', ')}`,
          target_date: '',
        });
        createdTopics++;
      }
    }
  }

  console.log(`Import complete: subjects=${createdSubjects}, topics=${createdTopics}, teacher_subjects=${createdTs}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
