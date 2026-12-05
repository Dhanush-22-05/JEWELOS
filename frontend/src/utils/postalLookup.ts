export interface PostalLocation {
  city: string
  state: string
  pincode: string
}

// ─── Comprehensive Database of Major Indian Cities & Principal Postal Codes ───
export const INDIAN_CITIES_DATABASE: PostalLocation[] = [
  // Tamil Nadu
  { city: 'Chennai', state: 'Tamil Nadu', pincode: '600001' },
  { city: 'Madurai', state: 'Tamil Nadu', pincode: '625001' },
  { city: 'Coimbatore', state: 'Tamil Nadu', pincode: '641001' },
  { city: 'Tiruchirappalli', state: 'Tamil Nadu', pincode: '620001' },
  { city: 'Salem', state: 'Tamil Nadu', pincode: '636001' },
  { city: 'Tirunelveli', state: 'Tamil Nadu', pincode: '627001' },
  { city: 'Tiruppur', state: 'Tamil Nadu', pincode: '641601' },
  { city: 'Erode', state: 'Tamil Nadu', pincode: '638001' },
  { city: 'Vellore', state: 'Tamil Nadu', pincode: '632001' },
  { city: 'Thanjavur', state: 'Tamil Nadu', pincode: '613001' },
  { city: 'Dindigul', state: 'Tamil Nadu', pincode: '624001' },
  { city: 'Kanchipuram', state: 'Tamil Nadu', pincode: '631501' },
  { city: 'Karur', state: 'Tamil Nadu', pincode: '639001' },
  { city: 'Cuddalore', state: 'Tamil Nadu', pincode: '607001' },
  { city: 'Nagercoil', state: 'Tamil Nadu', pincode: '629001' },
  { city: 'Hosur', state: 'Tamil Nadu', pincode: '635109' },
  { city: 'Kumbakonam', state: 'Tamil Nadu', pincode: '612001' },
  { city: 'Tiruvannamalai', state: 'Tamil Nadu', pincode: '606601' },
  { city: 'Pudukkottai', state: 'Tamil Nadu', pincode: '622001' },
  { city: 'Sivakasi', state: 'Tamil Nadu', pincode: '626123' },
  { city: 'Thoothukudi', state: 'Tamil Nadu', pincode: '628001' },
  { city: 'Theni', state: 'Tamil Nadu', pincode: '625531' },
  { city: 'Namakkal', state: 'Tamil Nadu', pincode: '637001' },
  { city: 'Villupuram', state: 'Tamil Nadu', pincode: '605602' },
  { city: 'Nagapattinam', state: 'Tamil Nadu', pincode: '611001' },
  { city: 'Dharmapuri', state: 'Tamil Nadu', pincode: '636701' },
  { city: 'Ramanathapuram', state: 'Tamil Nadu', pincode: '623501' },
  { city: 'Virudhunagar', state: 'Tamil Nadu', pincode: '626001' },
  { city: 'Perambalur', state: 'Tamil Nadu', pincode: '621212' },
  { city: 'Ariyalur', state: 'Tamil Nadu', pincode: '621704' },
  { city: 'Tambaram', state: 'Tamil Nadu', pincode: '600045' },
  { city: 'Chromepet', state: 'Tamil Nadu', pincode: '600044' },

  // Kerala
  { city: 'Thiruvananthapuram', state: 'Kerala', pincode: '695001' },
  { city: 'Kochi', state: 'Kerala', pincode: '682001' },
  { city: 'Kozhikode', state: 'Kerala', pincode: '673001' },
  { city: 'Thrissur', state: 'Kerala', pincode: '680001' },
  { city: 'Kollam', state: 'Kerala', pincode: '691001' },
  { city: 'Palakkad', state: 'Kerala', pincode: '678001' },
  { city: 'Alappuzha', state: 'Kerala', pincode: '688001' },
  { city: 'Kannur', state: 'Kerala', pincode: '670001' },
  { city: 'Kottayam', state: 'Kerala', pincode: '686001' },
  { city: 'Malappuram', state: 'Kerala', pincode: '676505' },
  { city: 'Kasaragod', state: 'Kerala', pincode: '671121' },
  { city: 'Pathanamthitta', state: 'Kerala', pincode: '689645' },
  { city: 'Idukki', state: 'Kerala', pincode: '685603' },
  { city: 'Wayanad', state: 'Kerala', pincode: '673121' },

  // Karnataka
  { city: 'Bengaluru', state: 'Karnataka', pincode: '560001' },
  { city: 'Mysuru', state: 'Karnataka', pincode: '570001' },
  { city: 'Mangaluru', state: 'Karnataka', pincode: '575001' },
  { city: 'Hubballi', state: 'Karnataka', pincode: '580020' },
  { city: 'Belagavi', state: 'Karnataka', pincode: '590001' },
  { city: 'Kalaburagi', state: 'Karnataka', pincode: '585101' },
  { city: 'Davanagere', state: 'Karnataka', pincode: '577001' },
  { city: 'Ballari', state: 'Karnataka', pincode: '583101' },
  { city: 'Shivamogga', state: 'Karnataka', pincode: '577201' },
  { city: 'Tumakuru', state: 'Karnataka', pincode: '572101' },
  { city: 'Udupi', state: 'Karnataka', pincode: '576101' },
  { city: 'Bidar', state: 'Karnataka', pincode: '585401' },
  { city: 'Raichur', state: 'Karnataka', pincode: '584101' },
  { city: 'Hassan', state: 'Karnataka', pincode: '573201' },

  // Andhra Pradesh & Telangana
  { city: 'Hyderabad', state: 'Telangana', pincode: '500001' },
  { city: 'Secunderabad', state: 'Telangana', pincode: '500003' },
  { city: 'Warangal', state: 'Telangana', pincode: '506001' },
  { city: 'Nizamabad', state: 'Telangana', pincode: '503001' },
  { city: 'Karimnagar', state: 'Telangana', pincode: '505001' },
  { city: 'Visakhapatnam', state: 'Andhra Pradesh', pincode: '530001' },
  { city: 'Vijayawada', state: 'Andhra Pradesh', pincode: '520001' },
  { city: 'Guntur', state: 'Andhra Pradesh', pincode: '522001' },
  { city: 'Nellore', state: 'Andhra Pradesh', pincode: '524001' },
  { city: 'Kurnool', state: 'Andhra Pradesh', pincode: '518001' },
  { city: 'Rajahmundry', state: 'Andhra Pradesh', pincode: '533101' },
  { city: 'Tirupati', state: 'Andhra Pradesh', pincode: '517501' },
  { city: 'Kakinada', state: 'Andhra Pradesh', pincode: '533001' },
  { city: 'Kadapa', state: 'Andhra Pradesh', pincode: '516001' },
  { city: 'Anantapur', state: 'Andhra Pradesh', pincode: '515001' },

  // Maharashtra
  { city: 'Mumbai', state: 'Maharashtra', pincode: '400001' },
  { city: 'Pune', state: 'Maharashtra', pincode: '411001' },
  { city: 'Nagpur', state: 'Maharashtra', pincode: '440001' },
  { city: 'Thane', state: 'Maharashtra', pincode: '400601' },
  { city: 'Nashik', state: 'Maharashtra', pincode: '422001' },
  { city: 'Navi Mumbai', state: 'Maharashtra', pincode: '400703' },
  { city: 'Aurangabad', state: 'Maharashtra', pincode: '431001' },
  { city: 'Solapur', state: 'Maharashtra', pincode: '413001' },
  { city: 'Kolhapur', state: 'Maharashtra', pincode: '416001' },
  { city: 'Amravati', state: 'Maharashtra', pincode: '444601' },
  { city: 'Jalgaon', state: 'Maharashtra', pincode: '425001' },
  { city: 'Nanded', state: 'Maharashtra', pincode: '431601' },
  { city: 'Sangli', state: 'Maharashtra', pincode: '416416' },

  // Gujarat
  { city: 'Ahmedabad', state: 'Gujarat', pincode: '380001' },
  { city: 'Surat', state: 'Gujarat', pincode: '395001' },
  { city: 'Vadodara', state: 'Gujarat', pincode: '390001' },
  { city: 'Rajkot', state: 'Gujarat', pincode: '360001' },
  { city: 'Bhavnagar', state: 'Gujarat', pincode: '364001' },
  { city: 'Jamnagar', state: 'Gujarat', pincode: '361001' },
  { city: 'Gandhinagar', state: 'Gujarat', pincode: '382010' },
  { city: 'Junagadh', state: 'Gujarat', pincode: '362001' },
  { city: 'Anand', state: 'Gujarat', pincode: '388001' },
  { city: 'Navsari', state: 'Gujarat', pincode: '396445' },

  // Delhi & NCR
  { city: 'Delhi', state: 'Delhi', pincode: '110001' },
  { city: 'New Delhi', state: 'Delhi', pincode: '110001' },
  { city: 'Noida', state: 'Uttar Pradesh', pincode: '201301' },
  { city: 'Greater Noida', state: 'Uttar Pradesh', pincode: '201308' },
  { city: 'Gurugram', state: 'Haryana', pincode: '122001' },
  { city: 'Faridabad', state: 'Haryana', pincode: '121001' },
  { city: 'Ghaziabad', state: 'Uttar Pradesh', pincode: '201001' },

  // Rajasthan
  { city: 'Jaipur', state: 'Rajasthan', pincode: '302001' },
  { city: 'Jodhpur', state: 'Rajasthan', pincode: '342001' },
  { city: 'Kota', state: 'Rajasthan', pincode: '324001' },
  { city: 'Bikaner', state: 'Rajasthan', pincode: '334001' },
  { city: 'Ajmer', state: 'Rajasthan', pincode: '305001' },
  { city: 'Udaipur', state: 'Rajasthan', pincode: '313001' },
  { city: 'Bhilwara', state: 'Rajasthan', pincode: '311001' },
  { city: 'Alwar', state: 'Rajasthan', pincode: '301001' },

  // Uttar Pradesh
  { city: 'Lucknow', state: 'Uttar Pradesh', pincode: '226001' },
  { city: 'Kanpur', state: 'Uttar Pradesh', pincode: '208001' },
  { city: 'Varanasi', state: 'Uttar Pradesh', pincode: '221001' },
  { city: 'Agra', state: 'Uttar Pradesh', pincode: '282001' },
  { city: 'Prayagraj', state: 'Uttar Pradesh', pincode: '211001' },
  { city: 'Meerut', state: 'Uttar Pradesh', pincode: '250001' },
  { city: 'Bareilly', state: 'Uttar Pradesh', pincode: '243001' },
  { city: 'Aligarh', state: 'Uttar Pradesh', pincode: '202001' },
  { city: 'Moradabad', state: 'Uttar Pradesh', pincode: '244001' },
  { city: 'Gorakhpur', state: 'Uttar Pradesh', pincode: '273001' },
  { city: 'Mathura', state: 'Uttar Pradesh', pincode: '281001' },

  // West Bengal
  { city: 'Kolkata', state: 'West Bengal', pincode: '700001' },
  { city: 'Howrah', state: 'West Bengal', pincode: '711101' },
  { city: 'Durgapur', state: 'West Bengal', pincode: '713201' },
  { city: 'Asansol', state: 'West Bengal', pincode: '713301' },
  { city: 'Siliguri', state: 'West Bengal', pincode: '734001' },

  // Madhya Pradesh
  { city: 'Indore', state: 'Madhya Pradesh', pincode: '452001' },
  { city: 'Bhopal', state: 'Madhya Pradesh', pincode: '462001' },
  { city: 'Jabalpur', state: 'Madhya Pradesh', pincode: '482001' },
  { city: 'Gwalior', state: 'Madhya Pradesh', pincode: '474001' },
  { city: 'Ujjain', state: 'Madhya Pradesh', pincode: '456001' },

  // Punjab, Haryana & Chandigarh
  { city: 'Chandigarh', state: 'Chandigarh', pincode: '160001' },
  { city: 'Ludhiana', state: 'Punjab', pincode: '141001' },
  { city: 'Amritsar', state: 'Punjab', pincode: '143001' },
  { city: 'Jalandhar', state: 'Punjab', pincode: '144001' },
  { city: 'Patiala', state: 'Punjab', pincode: '147001' },
  { city: 'Panipat', state: 'Haryana', pincode: '132103' },
  { city: 'Ambala', state: 'Haryana', pincode: '133001' },
  { city: 'Karnal', state: 'Haryana', pincode: '132001' },

  // Bihar & Jharkhand
  { city: 'Patna', state: 'Bihar', pincode: '800001' },
  { city: 'Gaya', state: 'Bihar', pincode: '823001' },
  { city: 'Bhagalpur', state: 'Bihar', pincode: '812001' },
  { city: 'Muzaffarpur', state: 'Bihar', pincode: '842001' },
  { city: 'Ranchi', state: 'Jharkhand', pincode: '834001' },
  { city: 'Jamshedpur', state: 'Jharkhand', pincode: '831001' },
  { city: 'Dhanbad', state: 'Jharkhand', pincode: '826001' },

  // Odisha & Chhattisgarh
  { city: 'Bhubaneswar', state: 'Odisha', pincode: '751001' },
  { city: 'Cuttack', state: 'Odisha', pincode: '753001' },
  { city: 'Rourkela', state: 'Odisha', pincode: '769001' },
  { city: 'Raipur', state: 'Chhattisgarh', pincode: '492001' },
  { city: 'Bhilai', state: 'Chhattisgarh', pincode: '490006' },

  // Other States & UTs
  { city: 'Guwahati', state: 'Assam', pincode: '781001' },
  { city: 'Dehradun', state: 'Uttarakhand', pincode: '248001' },
  { city: 'Haridwar', state: 'Uttarakhand', pincode: '249401' },
  { city: 'Shimla', state: 'Himachal Pradesh', pincode: '171001' },
  { city: 'Srinagar', state: 'Jammu & Kashmir', pincode: '190001' },
  { city: 'Jammu', state: 'Jammu & Kashmir', pincode: '180001' },
  { city: 'Panaji', state: 'Goa', pincode: '403001' },
  { city: 'Margao', state: 'Goa', pincode: '403601' },
  { city: 'Puducherry', state: 'Puducherry', pincode: '605001' },
]

// Common Aliases & Short Names Map
const CITY_ALIASES: Record<string, string> = {
  tvm: 'Tiruvannamalai',
  trivandrum: 'Thiruvananthapuram',
  kovai: 'Coimbatore',
  trichy: 'Tiruchirappalli',
  nellai: 'Tirunelveli',
  tanjore: 'Thanjavur',
  tuticorin: 'Thoothukudi',
  madras: 'Chennai',
  bangalore: 'Bengaluru',
  mysore: 'Mysuru',
  mangalore: 'Mangaluru',
  hubli: 'Hubballi',
  belgaum: 'Belagavi',
  calicut: 'Kozhikode',
  cochin: 'Kochi',
  ernakulam: 'Kochi',
  quilon: 'Kollam',
  alleppey: 'Alappuzha',
  bombay: 'Mumbai',
  poona: 'Pune',
  nasik: 'Nashik',
  baroda: 'Vadodara',
  calcutta: 'Kolkata',
  banaras: 'Varanasi',
  kashi: 'Varanasi',
  allahabad: 'Prayagraj',
  gurgaon: 'Gurugram',
  pondicherry: 'Puducherry',
  vizag: 'Visakhapatnam',
}

/**
 * Normalizes city name input
 */
function normalizeName(str: string): string {
  return str.trim().toLowerCase().replace(/[^a-z0-9]/g, '')
}

/**
 * Fast local lookup for City -> State & Pincode
 */
export function findLocationByCity(cityName: string): PostalLocation | null {
  if (!cityName || !cityName.trim()) return null
  const clean = normalizeName(cityName)
  if (!clean) return null

  // Check aliases first
  const canonical = CITY_ALIASES[clean]
  if (canonical) {
    const found = INDIAN_CITIES_DATABASE.find(
      (c) => normalizeName(c.city) === normalizeName(canonical)
    )
    if (found) return found
  }

  // Exact match
  const exact = INDIAN_CITIES_DATABASE.find(
    (c) => normalizeName(c.city) === clean
  )
  if (exact) return exact

  // Prefix match
  const prefix = INDIAN_CITIES_DATABASE.find((c) =>
    normalizeName(c.city).startsWith(clean)
  )
  if (prefix) return prefix

  return null
}

/**
 * Fast local lookup for Pincode -> City & State
 */
export function findLocationByPincode(pincode: string): PostalLocation | null {
  const clean = pincode.trim().replace(/\D/g, '')
  if (clean.length !== 6) return null

  const exact = INDIAN_CITIES_DATABASE.find((c) => c.pincode === clean)
  if (exact) return exact

  return null
}

/**
 * Live India Post Postal API lookup for exact 6-digit PIN codes
 */
export async function fetchOnlinePincodeDetails(pincode: string): Promise<PostalLocation | null> {
  const clean = pincode.trim().replace(/\D/g, '')
  if (clean.length !== 6) return null

  // Check local cache first
  const localMatch = findLocationByPincode(clean)
  if (localMatch) return localMatch

  try {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 3500)
    const res = await fetch(`https://api.postalpincode.in/pincode/${clean}`, {
      signal: controller.signal,
    })
    clearTimeout(timer)

    if (!res.ok) return null
    const data = await res.json()
    if (
      Array.isArray(data) &&
      data[0] &&
      data[0].Status === 'Success' &&
      Array.isArray(data[0].PostOffice) &&
      data[0].PostOffice.length > 0
    ) {
      const po = data[0].PostOffice[0]
      const city = po.District || po.Block || po.Name || 'Unknown City'
      const state = po.State || ''
      return {
        city,
        state,
        pincode: clean,
      }
    }
  } catch {
    // Network or CORS error — fallback gracefully
  }

  return null
}

/**
 * Filter suggestions for City input autocomplete
 */
export function getCitySuggestions(query: string, limit = 6): PostalLocation[] {
  if (!query || query.trim().length < 2) return []
  const clean = normalizeName(query)

  const aliasTarget = CITY_ALIASES[clean]
  const targetClean = aliasTarget ? normalizeName(aliasTarget) : clean

  return INDIAN_CITIES_DATABASE.filter((c) => {
    const cClean = normalizeName(c.city)
    return cClean.includes(targetClean) || cClean.startsWith(clean)
  }).slice(0, limit)
}

// ─── 28 Indian States & 8 Union Territories ────────────────────────────────────
export const INDIAN_STATES = [
  'Andhra Pradesh',
  'Arunachal Pradesh',
  'Assam',
  'Bihar',
  'Chhattisgarh',
  'Goa',
  'Gujarat',
  'Haryana',
  'Himachal Pradesh',
  'Jharkhand',
  'Karnataka',
  'Kerala',
  'Madhya Pradesh',
  'Maharashtra',
  'Manipur',
  'Meghalaya',
  'Mizoram',
  'Nagaland',
  'Odisha',
  'Punjab',
  'Rajasthan',
  'Sikkim',
  'Tamil Nadu',
  'Telangana',
  'Tripura',
  'Uttar Pradesh',
  'Uttarakhand',
  'West Bengal',
  // Union Territories
  'Andaman and Nicobar Islands',
  'Chandigarh',
  'Dadra and Nagar Haveli and Daman and Diu',
  'Delhi',
  'Jammu and Kashmir',
  'Ladakh',
  'Lakshadweep',
  'Puducherry',
] as const

/**
 * Normalizes state name to official Indian state.
 * If input is a city or invalid non-state text (like 'tvm'), it resolves the actual state
 * if known from the city database, or rejects it (returns null).
 */
export function normalizeIndianState(raw: string | null | undefined): string | null {
  if (!raw) return null
  const trimmed = raw.trim()
  if (!trimmed) return null
  const clean = normalizeName(trimmed)

  // Direct match against official states
  const matchedState = INDIAN_STATES.find(
    (s) => normalizeName(s) === clean
  )
  if (matchedState) return matchedState

  // Common aliases & abbreviations
  if (clean === 'tn' || clean === 'tamilnadu') return 'Tamil Nadu'
  if (clean === 'kl' || clean === 'kerala') return 'Kerala'
  if (clean === 'ka' || clean === 'karnataka') return 'Karnataka'
  if (clean === 'mh' || clean === 'maharashtra') return 'Maharashtra'
  if (clean === 'gj' || clean === 'gujarat') return 'Gujarat'
  if (clean === 'ap' || clean === 'andhra' || clean === 'andhrapradesh') return 'Andhra Pradesh'
  if (clean === 'ts' || clean === 'tg' || clean === 'telangana') return 'Telangana'
  if (clean === 'up' || clean === 'uttarpradesh') return 'Uttar Pradesh'
  if (clean === 'mp' || clean === 'madhyapradesh') return 'Madhya Pradesh'
  if (clean === 'wb' || clean === 'westbengal') return 'West Bengal'
  if (clean === 'dl' || clean === 'delhi' || clean === 'newdelhi') return 'Delhi'
  if (clean === 'py' || clean === 'pondicherry') return 'Puducherry'

  // If a city was mistakenly entered in the state field (e.g. 'tvm', 'madurai', 'chennai', 'mumbai', etc.)
  // Resolve to the actual state that city belongs to!
  const cityMatch = findLocationByCity(trimmed)
  if (cityMatch) {
    return cityMatch.state
  }

  return null
}

/**
 * Checks if a string is a recognized Indian state or UT.
 */
export function isValidIndianState(state: string | null | undefined): boolean {
  return normalizeIndianState(state) !== null
}


