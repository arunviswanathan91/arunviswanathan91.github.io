import { PREVIEW_USER_ID as U } from "./schema.ts";

// Extra sample rows for preview mode (swipe screens). Plain SQL, run after seed.ts; "current_date"
// means today in India, as in seed.ts. Opportunities have no user_id default, so it is given here.
// Five made-up research openings, all "New" so they sit in the Opportunities swipe deck: four carry
// a full decision brief (version 2, the shape pipeline/src/enrich/assessment.ts writes) and one the
// older context-only shape, so both card layouts render.
const ID = (n: number) => `'c0c0c0c0-0000-4000-8000-00000000000${n}'`;
const day = 864e5;
const stamp = (daysAgo: number) => new Date(Date.now() - daysAgo * day).toISOString();
const asOf = stamp(1).slice(0, 10);
const json = (value: unknown) => `$j$${JSON.stringify(value)}$j$::jsonb`;
const claim = (basis: string, text: string, source_ids: number[] = []) => ({ text, basis, source_ids });
const money = (low: number, high: number, basis: string, note: string, source_ids: number[] = []) => ({ low, high, basis, source_ids, note });
const conversion = (fromCurrency: string, rate: number, display: string) => ({
  fromCurrency, toCurrency: "INR", rate, asOf, provider: "fawazahmed0/exchange-api", display,
  sourceUrl: `https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/${fromCurrency.toLowerCase()}.json`,
});
const preferences = {
  interests: ["Cancer immunology", "Tumour microenvironment", "Spatial biology"], avoid: [],
  nationality: "India", residence: "India", displayCurrency: "INR", household: 1, housing: "shared",
  careerGoal: "Build translational cancer research skills, then lead a group or move into industry",
};
const source = (label: string, url: string, daysAgo = 3) => ({ label, url, checked_at: stamp(daysAgo) });

const glasgow = {
  version: 2, preferences,
  topic: "How conventional cancer therapies shape anti-tumour immunity, studied with in vivo mouse cancer models, tumour immune profiling and functional screening.",
  fit: {
    verdict: "direct",
    reason: "The role studies the tumour immune niche in mouse models of pancreatic cancer, close to your obesity and PDAC microenvironment work. Your in vivo, flow cytometry and IHC experience covers most of the essentials.",
    strengths: ["The pancreatic tumour immune microenvironment is your current PhD topic.", "Hands-on in vivo tumour models, flow cytometry and IHC are all listed as essential.", "Your spatial transcriptomics analysis fits the group's plan to add spatial profiling."],
    gaps: ["CRISPR screening in primary T cells is desirable and not yet in your record.", "The group expects first-author papers in immunology journals; yours are in cancer biology journals."],
  },
  sections: {
    role: claim("listing", "Design and run in vivo studies of therapy response in mouse pancreatic and colorectal cancer models; run high-parameter flow cytometry, single-cell and spatial profiling; analyse the data in R or Python; publish and co-supervise PhD students. Essential: a PhD in immunology, cancer biology or a related field, and in vivo experience.", [1]),
    contract: claim("listing", "Full time (35 hours a week), fixed term for 3 years, funded by a core institute grant. No teaching. Grade 7, spine points 30 to 36; the starting point depends on experience.", [1]),
    institution: claim("source", "A cancer research institute with core facilities for flow cytometry, imaging and genomics and an in vivo unit on site. It runs a postdoc training programme with career mentoring.", [2]),
    place: claim("general", "The institute is on a west-end campus about 25 minutes by bus from the city centre. Shared flats in the west end are popular with researchers; the south side is cheaper."),
    population: claim("source", "About 620,000 people in the city itself (2022).", [3]),
    climate: claim("general", "Mild, wet and windy. Winters are around 1 to 7 °C with short days; summers around 12 to 19 °C. Rain is common in every season."),
    transport: claim("general", "Buses, a small subway loop and suburban trains. Many researchers cycle or walk; a monthly bus pass costs roughly £60 to £75."),
    living: claim("general", "An English-speaking city with a large student population. The NHS covers healthcare once the immigration health surcharge is paid with the visa."),
    inclusion: claim("source", "The institute lists a dignity at work policy, staff networks and a confidential reporting route. Experiences vary; ask current postdocs.", [2]),
    visa: claim("source", "Eligible for a Skilled Worker visa if the employer sponsors the role and the salary meets the threshold for research occupations; postdoctoral roles usually qualify. The immigration health surcharge is paid up front for the length of the visa.", [4]),
    tax: claim("estimate", "Income tax and National Insurance are deducted through payroll. Scotland has its own income tax bands, slightly higher than England's at this salary.", [5]),
    career: claim("estimate", "Three years of in vivo tumour immunology with single-cell and spatial methods is a strong base for a fellowship application or a translational industry role."),
    relocation: claim("general", "Plan for the visa and health surcharge, a biometrics appointment, a rental deposit of about one month's rent, and opening a UK bank account after arrival.", [4]),
  },
  money: {
    currency: "GBP", contract_percent: 100, salary_basis: "listed",
    gross: money(3167, 3750, "listing", "£38,000 to £45,000 a year, divided by 12.", [1]),
    deductions: money(920, 1150, "estimate", "Scottish income tax, National Insurance and a 9.8% pension contribution.", [5]),
    rent: money(550, 750, "general", "A room in a shared flat; a one-bedroom flat is roughly £800 to £1,100."),
    essentials: money(450, 650, "estimate", "Food, a share of utilities and council tax, phone and a bus pass."),
    upfront: money(4000, 5500, "estimate", "Visa fee, 3 years of the health surcharge, flights and a deposit.", [4]),
    assumptions: ["Pay is the listed range; the starting point on the scale is not yet known.", "Deductions assume a full tax year at Scottish rates and the institute pension scheme.", "Upfront costs assume the employer does not reimburse the visa or health surcharge."],
  },
  questions: ["Which spine point would I start on, and when are the annual increments?", "Are the visa and health surcharge reimbursed?", "How is authorship decided on shared projects?", "Who holds the animal project licence, and is training provided?"],
  next_steps: ["Ask HR about sponsorship and relocation support.", "Tailor the cover letter to the group's in vivo therapy studies.", "Line up two referees who know your in vivo work.", "Check shared-flat listings in the west end for real rents."],
};

const heidelberg = {
  version: 2, preferences,
  topic: "Mapping how the earliest pancreatic lesions recruit and exclude immune cells, using spatial transcriptomics and multiplexed imaging of human tissue.",
  fit: {
    verdict: "transferable",
    reason: "Your PDAC biology and spatial data analysis carry over, but the role is mostly computational work on human tissue, while your strength is wet-lab work in mouse models.",
    strengths: ["Early PDAC and the immune niche match your thesis question.", "You have analysed spatial transcriptomics data for a published figure.", "Multiplexed IHC experience helps with the imaging arm."],
    gaps: ["The role asks for daily R or Python analysis of large spatial datasets; your coding is intermediate.", "German is not required, but the clinical collaborators work mostly in German.", "Human tissue work needs ethics training you have not done yet."],
  },
  sections: {
    role: claim("listing", "Analyse spatial transcriptomics and multiplexed imaging of resected human pancreas, build cell-neighbourhood maps of early lesions and work with pathologists on annotation. Essential: a PhD in a life science or computational field and experience with single-cell or spatial data in R or Python.", [1]),
    contract: claim("listing", "A 100% position, fixed term for 2 years, with a possible extension subject to funding. Pay on the TV-L E13 scale; the step depends on prior postdoc experience.", [1, 4]),
    institution: claim("source", "A spatial biology centre attached to the university hospital, with a shared imaging core, a sequencing unit and a biobank of resected pancreas tissue.", [2]),
    place: claim("general", "A small university city on a river, with the science campus north of it. Rooms in shared flats go fast; many researchers start in a temporary furnished room."),
    population: claim("source", "About 160,000 people (2023).", [3]),
    climate: claim("general", "One of the warmest places in Germany: summers often 25 to 30 °C, winters around 0 to 6 °C with little snow."),
    transport: claim("general", "Trams and buses cover the city; a Deutschlandticket costs about €58 a month and includes regional trains. Cycling is common."),
    living: claim("general", "Work runs in English at the centre, but letters from the city, the landlord and the health insurer come in German. Public health insurance is deducted from pay."),
    inclusion: claim("source", "The centre has an international office, an equal opportunities officer and an anonymous reporting channel.", [2]),
    visa: claim("source", "Researchers from outside the EU usually come on a researcher residence permit or an EU Blue Card; the centre's international office helps with the application. Apply for the national visa before travelling.", [5]),
    tax: claim("estimate", "Income tax and social insurance (pension, health, unemployment and care) together take roughly 38 to 42% of gross pay at this level."),
    career: claim("estimate", "Two years of spatial analysis on human tissue would make your profile strongly computational, which suits translational labs and industry spatial-biology teams."),
    relocation: claim("general", "Register your address within two weeks of moving in, open a bank account and choose a public health insurer before the first payslip."),
  },
  money: {
    currency: "EUR", contract_percent: 100, salary_basis: "pay_scale",
    gross: money(4400, 4700, "source", "TV-L E13, steps 1 to 2, monthly.", [4]),
    deductions: money(1700, 1950, "estimate", "Tax class 1, no church tax, public health insurance."),
    rent: money(550, 800, "general", "A room in a shared flat."),
    essentials: money(450, 650, "estimate", "Food, a share of utilities, phone and a Deutschlandticket."),
    upfront: money(2500, 4000, "estimate", "Visa fee, flights, a deposit of up to three months' rent and furnishing."),
    assumptions: ["Pay assumes TV-L E13 at step 1 or 2; earlier postdoc years may raise the step.", "Deductions assume tax class 1 and public health insurance.", "A possible extension is not counted."],
  },
  currency_conversion: conversion("EUR", 97.8, "≈ ₹4.3 – 4.6 lakh a month"),
  questions: ["Which TV-L step would I start on?", "Is the extension funded, or does it depend on a new grant?", "How much wet-lab work is expected, against analysis?", "Is there help with the researcher residence permit?"],
  next_steps: ["Refresh your spatial-analysis skills on a public dataset before an interview.", "Ask the international office about visa timelines.", "Look for a temporary furnished room for the first months."],
};

const copenhagen = {
  version: 2, preferences,
  topic: "Building statistical models of tumour evolution from whole-genome sequencing of large cancer cohorts.",
  fit: {
    verdict: "weak",
    reason: "A fully computational genomics role on bulk sequencing data. Your strengths are wet-lab tumour biology and spatial profiling, so most of the essentials would be new.",
    strengths: ["Your cancer biology background helps interpret driver mutations.", "Your Bayesian cell-composition model shows an interest in statistical modelling."],
    gaps: ["Essential: strong programming in Python or R and experience with genome sequencing pipelines.", "No wet-lab component, so your bench skills would go unused.", "The group publishes mainly in methods journals."],
  },
  sections: {
    role: claim("listing", "Develop statistical and machine-learning models of clonal evolution from whole-genome sequencing of 10,000 tumours, and maintain the analysis pipelines on a national compute cluster. Essential: a PhD in bioinformatics, statistics or a related field, and strong Python or R.", [1]),
    contract: claim("listing", "Full time for 2 years, start by agreement. Pay follows the Danish collective agreement for academics, with a 17.1% employer pension contribution on top.", [1]),
    institution: claim("source", "A molecular medicine institute linked to the university hospital, with access to national health registries and a high-performance computing centre.", [2]),
    place: claim("general", "A compact, flat city; most researchers live within a 20-minute bike ride of work. Rooms are hard to find, and the public housing queue can take years."),
    population: claim("source", "About 660,000 people in the municipality (2024).", [3]),
    climate: claim("general", "Cool and windy: winters around 0 to 4 °C with long dark evenings, summers around 15 to 22 °C."),
    transport: claim("general", "Cycling is the main way to commute; the metro, S-trains and buses cover the rest. A monthly pass is about DKK 400 to 600."),
    living: claim("general", "English is widely spoken at work and day to day. Healthcare is free once you have a personal registration number and a health card."),
    inclusion: claim("source", "The institute has a code of conduct and a whistleblower scheme, and there is an international staff network.", [2]),
    visa: claim("source", "Researchers from outside the EU apply under the researcher scheme with the employer's help; processing takes about one to two months.", [4]),
    tax: claim("estimate", "An 8% labour market contribution plus income tax. Foreign researchers may qualify for a flat-rate researcher tax scheme for up to 7 years, which lowers deductions a lot.", [5]),
    career: claim("estimate", "Strong for a move into computational biology or biotech data science; weaker for a wet-lab or translational path."),
    relocation: claim("general", "Get a personal registration number, register with a doctor, set up digital ID and a bank account for public payments, and budget for a rental deposit of up to three months' rent."),
  },
  money: {
    currency: "DKK", contract_percent: 100, salary_basis: "listed",
    gross: money(32000, 34000, "listing", "Listed monthly pay without the employer pension share.", [1]),
    deductions: money(9000, 12500, "estimate", "The lower bound uses the researcher tax scheme, the upper bound ordinary tax.", [5]),
    rent: money(6000, 9000, "general", "A room or a small flat; deposits are high."),
    essentials: money(4500, 6000, "estimate", "Food, utilities, phone, a transit pass and a bike."),
    upfront: money(30000, 45000, "estimate", "Deposit of up to three months' rent, prepaid rent, flights and furnishing."),
    assumptions: ["Eligibility for the researcher tax scheme is not confirmed.", "Rent assumes a room or a small flat found within the first months."],
  },
  currency_conversion: conversion("DKK", 13.1, "≈ ₹4.8 – 5.2 lakh a month"),
  questions: ["Is the listed pay with or without the pension contribution?", "Would I qualify for the researcher tax scheme?", "Is there any wet-lab collaboration in the project?"],
  next_steps: ["Decide whether a fully computational role fits your plan before applying.", "If it does, build a small whole-genome analysis project on public data.", "Read the researcher tax scheme rules."],
};

const boston = {
  version: 2, preferences,
  topic: "How obesity rewires tumour metabolism and immune cell function in pancreatic and breast cancer, using mouse diet models, metabolomics and organoids.",
  fit: {
    verdict: "direct",
    reason: "The fellowship asks how excess weight shapes the tumour microenvironment, the core question of your PhD. Your diet-induced obesity models and PDAC immunology are a close match.",
    strengths: ["Diet-induced obesity models in PDAC mice are your main thesis system.", "The lab wants immune profiling of obese tumours, which you have published on.", "A fellowship lets you write your own project aims."],
    gaps: ["Metabolomics and isotope tracing are new to you.", "Boston rents leave little room in the lower budget scenario."],
  },
  sections: {
    role: claim("listing", "Lead an independent project on obesity and cancer metabolism, mentored by two faculty members, using diet-induced obesity mouse models, metabolomics and patient-derived organoids. Applicants must have finished a PhD within the last three years.", [1]),
    contract: claim("listing", "A two-year fellowship with a stipend on the NIH NRSA postdoctoral scale and health insurance included. A third year depends on progress and funding.", [1]),
    institution: claim("source", "A cancer centre with a metabolomics core, an organoid facility and a postdoc association that runs grant-writing courses.", [2]),
    place: claim("general", "A dense, walkable city; researchers often share apartments in the neighbouring towns across the river. Rents are among the highest in the country."),
    population: claim("source", "About 650,000 people in the city (2020 census); the metro area is close to 5 million.", [3]),
    climate: claim("general", "Four clear seasons: cold, snowy winters around -5 to 3 °C and warm, humid summers around 20 to 29 °C."),
    transport: claim("general", "Subway and buses, commuter rail and bike share; a monthly pass costs about $90."),
    living: claim("general", "English-speaking. Health insurance comes with the fellowship; dental and vision cover may cost extra."),
    inclusion: claim("source", "The centre has an office for diversity and inclusion, an ombuds office and an international scholar adviser.", [2]),
    visa: claim("source", "Fellows from abroad usually come on a J-1 research scholar visa sponsored by the centre; some J-1 categories carry a two-year home residency requirement.", [4]),
    tax: claim("estimate", "Federal and state income tax apply. Tax treaties can exempt part of a J-1 stipend for some nationalities for up to two years; Social Security and Medicare are usually not withheld in the first two years.", [5]),
    career: claim("estimate", "A named fellowship in obesity and cancer is a strong step toward a transition award or an independent fellowship."),
    relocation: claim("general", "Plan for the J-1 visa interview and SEVIS fee, first and last month's rent with a deposit, and building a US credit history from scratch.", [4]),
  },
  money: {
    currency: "USD", contract_percent: 100, salary_basis: "pay_scale",
    gross: money(5083, 5333, "source", "NRSA levels 0 to 1, annual stipend divided by 12.", [1]),
    deductions: money(800, 1150, "estimate", "Federal and state income tax; treaty relief is not counted.", [5]),
    rent: money(1700, 2400, "general", "A room in a shared apartment near the medical area."),
    essentials: money(1150, 1600, "estimate", "Food, a share of utilities, phone, a transit pass and insurance co-pays."),
    upfront: money(6000, 9000, "estimate", "Visa and SEVIS fees, flights, first and last month's rent and a deposit."),
    assumptions: ["The stipend follows the NRSA scale; the centre may add a supplement.", "Treaty tax relief is not counted.", "A studio flat costs roughly $2,600 to $3,200 a month."],
  },
  currency_conversion: conversion("USD", 88.2, "≈ ₹53.8 – 56.4 lakh a year"),
  questions: ["Does the centre top up the NRSA stipend?", "Does the J-1 carry the two-year home residency requirement?", "Who pays for metabolomics core time?", "What happens if the third year is not funded?"],
  next_steps: ["Draft a one-page proposal linking your PDAC obesity data to metabolism.", "Ask which J-1 category applies and whether the home residency rule attaches.", "Check that your PhD date fits the three-year eligibility window."],
};

const sb = (brief: Record<string, unknown>, sources: object[], references: object[], generatedDaysAgo: number) => ({
  context: { brief, sources, references, generated_at: stamp(generatedDaysAgo) },
  ...(brief.currency_conversion ? { currency_conversion: brief.currency_conversion } : {}),
});
const GLASGOW = sb({ ...glasgow, currency_conversion: conversion("GBP", 111.4, "≈ ₹42.3 – 50.1 lakh a year") }, [
  source("Clyde Institute careers: the job advert", "https://example.org/jobs/clyde-tumour-immunology-postdoc"),
  source("Clyde Institute: facilities and training", "https://example.org/clyde-institute/about"),
  source("National Records of Scotland: population estimates", "https://www.nrscotland.gov.uk/"),
  source("GOV.UK: Skilled Worker visa", "https://www.gov.uk/skilled-worker-visa"),
  source("GOV.UK: Scottish income tax", "https://www.gov.uk/scottish-income-tax"),
], [{ label: "GOV.UK: the immigration health surcharge", url: "https://www.gov.uk/healthcare-immigration-application", kind: "visa" }], 2);
const HEIDELBERG = sb(heidelberg, [
  source("Neckar Centre careers: the job advert", "https://example.org/jobs/neckar-spatial-postdoc"),
  source("Neckar Centre for Spatial Biology: about", "https://example.org/neckar-centre/about"),
  source("State statistics office: city population", "https://www.statistik-bw.de/"),
  source("TV-L pay table, E13", "https://example.org/pay-scales/tv-l-e13"),
  source("Make it in Germany: visas for researchers", "https://www.make-it-in-germany.com/en/visa-residence/types/research"),
], [{ label: "Make it in Germany: the EU Blue Card", url: "https://www.make-it-in-germany.com/en/visa-residence/types/eu-blue-card", kind: "visa" }], 4);
const COPENHAGEN = sb(copenhagen, [
  source("Øresund Institute careers: the job advert", "https://example.org/jobs/oresund-genomics-postdoc"),
  source("Øresund Institute of Molecular Medicine: about", "https://example.org/oresund-institute/about"),
  source("Statistics Denmark: population", "https://www.dst.dk/en"),
  source("New to Denmark: the researcher scheme", "https://www.nyidanmark.dk/en-GB"),
  source("Danish tax agency: the researcher tax scheme", "https://skat.dk/en-us"),
], [], 5);
const BOSTON = sb(boston, [
  source("Fenway Center fellowships: the call", "https://example.org/jobs/fenway-obesity-fellowship"),
  source("Fenway Center for Metabolic Oncology: cores and training", "https://example.org/fenway-center/about"),
  source("US Census Bureau: city population", "https://www.census.gov/"),
  source("US Department of State: exchange visitor visa", "https://travel.state.gov/content/travel/en/us-visas/study/exchange.html"),
  source("IRS: tax treaties", "https://www.irs.gov/individuals/international-taxpayers/tax-treaties"),
], [{ label: "J-1 visa: the two-year home residency requirement", url: "https://travel.state.gov/content/travel/en/us-visas/study/exchange/waiver-of-the-exchange-visitor.html", kind: "visa" }], 1);
const KOCHI = {
  context: {
    institution: "A translational oncology institute with an animal facility, a confocal imaging core and links to a regional cancer hospital.",
    place: "A port city on the coast; the institute is in the eastern suburbs, about 40 minutes from the old town.",
    population: "About 600,000 people in the city and over 2 million in the urban area.",
    climate: "Tropical: warm and humid all year at 24 to 32 °C, with heavy monsoon rain from June to September.",
    transport: "A metro line, buses and auto-rickshaws; many staff use two-wheelers.",
    living: "Close to home, with lower living costs and familiar language and food.",
    inclusion: "Not enough reliable information collected.",
    sources: [source("Malabar Institute careers page", "https://example.org/jobs/malabar-liver-cancer-ra", 6), source("Malabar Institute: facilities", "https://example.org/malabar-institute/facilities", 6)],
    generated_at: stamp(6),
  },
};

export const SQL = `
insert into public.opportunities(id, user_id, status, role, organization, organization_url, department, opportunity_type,
  location, city, region, country, is_remote, posted_at, deadline, match_score, fit_reason, score_breakdown,
  salary_display, salary_source, url, apply_url, source_count, sources_summary, summary, enrichment) values
 (${ID(1)}, '${U}', 'New', 'Postdoctoral Research Scientist, Tumour Immunology', 'Clyde Institute for Cancer Research', 'https://example.org/clyde-institute',
  'Tumour Immunology Group', 'Postdoc', 'Glasgow, Scotland, United Kingdom', 'Glasgow', 'Europe', 'United Kingdom', false,
  now() - interval '5 days', ((current_date + 24) + time '17:00') at time zone 'Europe/London', 82,
  'Matches cancer immunology, in vivo tumour models and single-cell profiling in your profile; pancreatic cancer experience is named as desirable.',
  ${json(GLASGOW)}, '£38,000 – £45,000 a year', 'Stated (API)', 'https://example.org/jobs/clyde-tumour-immunology-postdoc',
  'https://example.org/apply/clyde-4417', 2, 'Institute careers page, EURAXESS',
  'Join a tumour immunology group studying how chemotherapy and radiotherapy reshape anti-tumour immune responses in mouse models of pancreatic and colorectal cancer.', 'full'),
 (${ID(2)}, '${U}', 'New', 'Postdoctoral Fellow, Spatial Transcriptomics of Early Pancreatic Lesions', 'Neckar Centre for Spatial Biology', 'https://example.org/neckar-centre',
  'Spatial Genomics Lab', 'Postdoc', 'Heidelberg, Germany', 'Heidelberg', 'Europe', 'Germany', false,
  now() - interval '9 days', ((current_date + 12) + time '23:59') at time zone 'Europe/Berlin', 64,
  'Strong overlap on early PDAC and spatial profiling; the role leans computational.',
  ${json(HEIDELBERG)}, 'TV-L E13, about €4,400 – €4,700 a month', 'From text', 'https://example.org/jobs/neckar-spatial-postdoc',
  null, 1, 'EURAXESS',
  'Map immune cell neighbourhoods in early pancreatic lesions with spatial transcriptomics and multiplexed imaging of resected human tissue.', 'full'),
 (${ID(3)}, '${U}', 'New', 'Postdoc in Computational Cancer Genomics', 'Øresund Institute of Molecular Medicine', 'https://example.org/oresund-institute',
  null, 'Postdoc', 'Copenhagen, Denmark', 'Copenhagen', 'Europe', 'Denmark', false,
  now() - interval '3 days', ((current_date + 40) + time '23:59') at time zone 'Europe/Copenhagen', 41,
  'Cancer genomics overlaps your field, but the role is fully computational.',
  ${json(COPENHAGEN)}, 'DKK 37,000 – 39,500 a month incl. pension', 'Stated (API)', 'https://example.org/jobs/oresund-genomics-postdoc',
  'https://example.org/apply/oresund-2291', 1, 'Institute careers page',
  'Model clonal evolution from whole-genome sequencing of a 10,000-tumour cohort on a national compute cluster.', 'full'),
 (${ID(4)}, '${U}', 'New', 'Postdoctoral Fellowship in Obesity and Cancer Metabolism', 'Fenway Center for Metabolic Oncology', 'https://example.org/fenway-center',
  'Metabolic Oncology Program', 'Fellowship', 'Boston, MA, United States', 'Boston', 'North America', 'United States', false,
  now() - interval '2 days', ((current_date + 6) + time '17:00') at time zone 'America/New_York', 73,
  'Directly on obesity and the tumour microenvironment, your thesis question.',
  ${json(BOSTON)}, '$61,000 – $64,000 a year (NRSA scale)', 'From text', 'https://example.org/jobs/fenway-obesity-fellowship',
  'https://example.org/apply/fenway-fellowship', 3, 'Center site, Nature Careers, EURAXESS',
  'A two-year fellowship on how obesity rewires tumour metabolism and immunity, with your own project aims.', 'full'),
 (${ID(5)}, '${U}', 'New', 'Research Associate, Liver Cancer Drug Response', 'Malabar Institute of Translational Oncology', 'https://example.org/malabar-institute',
  'Experimental Therapeutics', 'Postdoc', 'Kochi, Kerala, India', 'Kochi', 'Kerala', 'India', false,
  now() - interval '11 days', null, 55,
  'Builds on your uttroside B work in liver cancer; xenograft and STAT3 experience match the essentials.',
  ${json(KOCHI)}, '₹75,000 – ₹90,000 a month', 'Stated (API)', 'https://example.org/jobs/malabar-liver-cancer-ra',
  null, 1, 'Institute careers page',
  'A short postdoctoral position testing natural-product compounds in hepatocellular carcinoma cell lines, organoids and xenografts, with a focus on STAT3 signalling and drug response.', 'context');
`;
