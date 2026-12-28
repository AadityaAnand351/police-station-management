/**
 * Fictional, synthetic demonstration data. All names, places and records are invented.
 */

const STATIONS = [
  { code: 'ALP', name: 'PS Alpha', sub: 'NTH', address: 'Sector 3, North Zone, Demo District' },
  { code: 'BRV', name: 'PS Bravo', sub: 'NTH', address: 'Ring Road Crossing, North Zone, Demo District' },
  { code: 'CHL', name: 'PS Charlie', sub: 'NTH', address: 'Old Market Road, North Zone, Demo District' },
  { code: 'DLT', name: 'PS Delta', sub: 'STH', address: 'Canal Road, South Zone, Demo District' },
  { code: 'ECH', name: 'PS Echo', sub: 'STH', address: 'Industrial Area Phase II, South Zone, Demo District' },
  { code: 'FXT', name: 'PS Foxtrot', sub: 'STH', address: 'Lake View Colony, South Zone, Demo District' },
];

// Officers per station: [SHO, ...IOs]. The first IO of PS Alpha is the primary IO demo login.
const OFFICERS = {
  ALP: {
    sho: ['Vikram Sehgal', 'Inspector'],
    ios: [['Rohit Sharma', 'Sub-Inspector'], ['Neha Kapoor', 'Sub-Inspector'], ['Arjun Mehta', 'Assistant Sub-Inspector'], ['Pooja Bansal', 'Sub-Inspector']],
  },
  BRV: {
    sho: ['Manoj Tiwari', 'Inspector'],
    ios: [['Sanjay Rathi', 'Sub-Inspector'], ['Kiran Joshi', 'Sub-Inspector'], ['Deepak Saini', 'Assistant Sub-Inspector']],
  },
  CHL: {
    sho: ['Anita Dutta', 'Inspector'],
    ios: [['Ravi Chauhan', 'Sub-Inspector'], ['Meera Pillai', 'Sub-Inspector'], ['Harish Negi', 'Assistant Sub-Inspector']],
  },
  DLT: {
    sho: ['Prakash Yadav', 'Inspector'],
    ios: [['Sunil Bhatt', 'Sub-Inspector'], ['Ritu Malik', 'Sub-Inspector'], ['Amit Khatri', 'Assistant Sub-Inspector']],
  },
  ECH: {
    sho: ['Farah Siddiqui', 'Inspector'],
    ios: [['Gaurav Sethi', 'Sub-Inspector'], ['Lata Menon', 'Sub-Inspector'], ['Naveen Rawat', 'Sub-Inspector']],
  },
  FXT: {
    sho: ['Rajesh Kumar Lal', 'Inspector'],
    ios: [['Tarun Ahuja', 'Sub-Inspector'], ['Shalini Gupta', 'Sub-Inspector'], ['Imran Qureshi', 'Assistant Sub-Inspector']],
  },
};

const SUPERVISORS = {
  acp: { NTH: ['Rajiv Malhotra', 'Assistant Commissioner of Police'], STH: ['Sunita Rao', 'Assistant Commissioner of Police'] },
  dcp: ['Anjali Verma', 'Deputy Commissioner of Police'],
};

const LOCATIONS = [
  'Central Market, Sector 4',
  'Block C, Sector 12',
  'Ring Road service lane near Bus Depot',
  'Metro Station parking, Gate 2',
  'Pocket B residential society',
  'Main Bazaar, Shop Row 3',
  'Community Park, Sector 9',
  'Industrial Area, Plot 46',
  'Railway Colony Road',
  'Lake View Apartments, Tower 5',
  'Old Market Chowk',
  'Canal Road near Water Works',
  'Sector 15 Housing Complex',
  'Bus Stand, Platform 2',
];

const COMPLAINANTS = [
  'R. K. Arora', 'S. Bhalla', 'M. Fernandes', 'P. Narang', 'A. Kulkarni', 'V. Iyer', 'T. Grewal',
  'N. Chopra', 'D. Mukherjee', 'H. Sandhu', 'K. Reddy', 'L. Thomas', 'B. Saxena', 'J. Dhillon',
];

const CATEGORY_TEMPLATES = {
  Theft: {
    titles: ['Theft of mobile phone from complainant', 'Theft of cash from shop counter', 'Theft of laptop from parked car', 'Theft of gas cylinder from residence'],
    desc: 'Complainant reported that the item was stolen at {loc}. No forced entry was observed. Approximate value of property involved has been noted from the complainant\'s statement.',
    priority: ['LOW', 'MEDIUM', 'MEDIUM'],
  },
  Burglary: {
    titles: ['House-breaking at locked residence', 'Burglary at electronics shop', 'Break-in at office premises', 'Burglary at godown during night hours'],
    desc: 'Premises at {loc} were found broken into. Lock of the main door was found damaged. Complainant has provided a list of missing articles.',
    priority: ['MEDIUM', 'HIGH'],
  },
  Robbery: {
    titles: ['Robbery of cash bag from shopkeeper', 'Robbery at knife-point near bus stand', 'Snatching of bag from delivery agent'],
    desc: 'Victim was intercepted by two unidentified persons at {loc} who took away valuables under threat. Victim sustained minor injuries.',
    priority: ['HIGH', 'CRITICAL'],
  },
  'Vehicle Theft': {
    titles: ['Theft of motorcycle from residential parking', 'Theft of car from market parking', 'Theft of scooter outside metro station', 'Theft of e-rickshaw from charging point'],
    desc: 'Vehicle parked at {loc} was found missing. Registration and chassis details have been taken from the owner and recorded.',
    priority: ['MEDIUM', 'MEDIUM', 'HIGH'],
  },
  'Chain Snatching': {
    titles: ['Chain snatching by motorcycle-borne persons', 'Snatching of gold chain during morning walk'],
    desc: 'Complainant reported that two persons on a motorcycle snatched a gold chain at {loc} and fled towards the main road.',
    priority: ['HIGH'],
  },
  'Cyber Fraud': {
    titles: ['Online banking fraud through phishing link', 'UPI fraud on pretext of refund', 'Fraudulent investment scheme via messaging app', 'Credit card misuse after OTP sharing'],
    desc: 'Complainant reported unauthorised debit from bank account after interaction with an unknown caller. Transaction references have been provided by the complainant.',
    priority: ['MEDIUM', 'HIGH'],
  },
  Cheating: {
    titles: ['Cheating in property sale agreement', 'Cheating on pretext of job placement', 'Cheating by fake travel agent'],
    desc: 'Complainant alleges that money was taken against a promise that was not fulfilled. Documentary evidence of payments has been submitted.',
    priority: ['LOW', 'MEDIUM'],
  },
  Assault: {
    titles: ['Assault during dispute over parking', 'Assault on shopkeeper by group of persons', 'Quarrel and assault at community function'],
    desc: 'Complainant was assaulted at {loc} following a verbal altercation. Medical examination of the injured has been conducted.',
    priority: ['MEDIUM', 'HIGH'],
  },
  'Missing Person': {
    titles: ['Missing report of elderly resident', 'Missing report of teenage student', 'Missing report of migrant worker'],
    desc: 'Family members reported that the person left home and has not returned. Last seen near {loc}. Photograph and description have been obtained.',
    priority: ['HIGH', 'CRITICAL'],
  },
  'Domestic Dispute': {
    titles: ['Complaint regarding domestic dispute', 'Complaint of harassment by relatives'],
    desc: 'Complainant has reported a dispute with family members at the residence. Counselling and statements of both parties are required.',
    priority: ['LOW', 'MEDIUM'],
  },
};

const ACTIONS = {
  common: [
    ['Visited scene of occurrence', 'Visited the spot, prepared a rough site plan and photographed the area.', 'Area is covered by two private CCTV cameras.', 'Collect CCTV footage from shop owners.'],
    ['Recorded statement of complainant', 'Detailed statement of the complainant was recorded. Sequence of events verified.', 'Complainant could partially describe the suspects.', 'Record statements of independent witnesses.'],
    ['Recorded statements of witnesses', 'Statements of two witnesses present near the spot were recorded.', 'Witness accounts are broadly consistent.', 'Verify suspect description against local records.'],
    ['Collected CCTV footage', 'CCTV footage from nearby establishments was collected on a storage device and seizure memo prepared.', 'Footage shows two persons near the spot at the relevant time.', 'Send footage for enhancement and identification.'],
    ['Verified local records', 'Checked records of previously involved persons in the area.', 'Two persons with similar modus operandi identified for verification.', 'Verify whereabouts of identified persons.'],
    ['Conducted local enquiry', 'Made enquiries from shopkeepers, residents and security guards in the vicinity.', 'One security guard noticed a suspicious vehicle.', 'Trace the vehicle through registration details.'],
  ],
  'Cyber Fraud': [
    ['Requested transaction details from bank', 'Written request sent to the bank nodal officer for beneficiary account details.', 'Funds were transferred to two accounts in another state.', 'Request freezing of beneficiary accounts.'],
    ['Coordinated with district cyber cell', 'Shared transaction trail and phone numbers with the cyber cell for technical analysis.', 'Numbers appear to be linked to a known fraud pattern.', 'Await technical analysis report.'],
  ],
  'Missing Person': [
    ['Circulated details of missing person', 'Photograph and description circulated to all police stations and hospitals in the district.', 'No matching report received so far.', 'Check railway station and bus stand CCTV.'],
    ['Checked hospitals and shelters', 'Enquiries made at government hospitals and night shelters.', 'No admission matching the description.', 'Continue enquiries with relatives in other towns.'],
  ],
  'Vehicle Theft': [
    ['Circulated vehicle details', 'Registration and chassis details circulated to all stations and checkpoints.', 'No recovery reported so far.', 'Check second-hand vehicle dealers and scrap yards.'],
  ],
  Assault: [
    ['Obtained medical examination report', 'Medical examination report of the injured was obtained from the hospital.', 'Injuries are simple in nature.', 'Record statements of the accused party.'],
  ],
};

const REVIEW_REMARKS = [
  'Progress noted. Proceed as proposed in next steps.',
  'Satisfactory. Expedite the pending enquiries.',
  'Report reviewed. Maintain the case diary properly.',
  'Good progress. Keep the complainant informed of developments.',
  'Reviewed. Ensure all seizure memos are signed by independent witnesses.',
];

const ACTION_REQUESTS = [
  'Statements of the remaining witnesses have not been recorded. Record them and submit a fresh report within 3 days.',
  'CCTV footage from the main road junction has not been collected. Obtain it before the next report.',
  'Verify the antecedents of the identified suspects and report findings.',
  'Site plan is incomplete. Prepare a detailed site plan with measurements.',
];

const INSTRUCTIONS = [
  'Coordinate with the district cyber cell and obtain the technical analysis report.',
  'Ensure the complainant\'s supplementary statement is recorded this week.',
  'Submit a consolidated progress report before the monthly crime review meeting.',
  'Verify the second-hand dealer registers in the area for the stolen property.',
  'Brief me on the status of the identified suspects at the earliest.',
];

const COMMENTS = [
  'This case has been flagged in the weekly review. Please prioritise.',
  'Complainant visited the station today seeking an update.',
  'Noted. Keep the case diary updated.',
];

const RESPONSES = [
  'Complied. Statements recorded and placed in the case file.',
  'Request has been sent. Awaiting reply; will update in the next report.',
  'Noted, sir. Action is being taken and will be reported shortly.',
  'Complied. Details verified and findings included in the latest report.',
];

module.exports = {
  STATIONS,
  OFFICERS,
  SUPERVISORS,
  LOCATIONS,
  COMPLAINANTS,
  CATEGORY_TEMPLATES,
  ACTIONS,
  REVIEW_REMARKS,
  ACTION_REQUESTS,
  INSTRUCTIONS,
  COMMENTS,
  RESPONSES,
};
