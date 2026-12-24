import { CatmullRomCurve3, Vector3 } from 'three'

export interface RoutePoint {
  x: number
  y: number
  z: number
  heading: number
  grade: number
  curvature: number
}

export interface RoadLocation {
  distance: number
  offset: number
  point: RoutePoint
}

export const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))
export const smoothstep = (a: number, b: number, value: number) => {
  const t = clamp((value - a) / (b - a), 0, 1)
  return t * t * (3 - 2 * t)
}
export const wrapAngle = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle))
const lerp = (a: number, b: number, t: number) => a + (b - a) * t

// The first 3 km retain the accepted Milestone 02 control points. The
// extension continues from the original endpoint using QL.1/Đèo Hải Vân
// geometry extracted from OpenStreetMap (© OpenStreetMap contributors, ODbL)
// and aligned to the accepted endpoint so position and tangent are continuous.
const prefixControls = [
  [0, 0], [18, 130], [-25, 275], [-114, 403], [-147, 550],
  [-75, 690], [32, 800], [46, 947], [-28, 1100], [-159, 1232],
  [-232, 1365], [-211, 1472], [-106, 1533], [-9, 1610],
  [-21, 1735], [-136, 1799], [-278, 1828], [-334, 1850],
  [-350, 1890], [-305, 1934], [-168, 2070], [-150, 2220],
  [-60, 2320], [-15, 2350],
]

export const extensionPolyline = [
  -148, 0, 513, 448, 668, 569, 806, 705, 915, 859, 974, 993, 996, 1097, 1000, 1167, 979, 1304, 920, 1429, 877, 1486, 801, 1563, 681, 1654, 390, 1840,
  303, 1910, 228, 1989, 166, 2078, 118, 2176, 3, 2536, -40, 2642, -92, 2744, -178, 2871, -306, 3019, -476, 3186, -1011, 3647, -1110, 3758, -1168, 3850, -1213, 3950,
  -1245, 4057, -1418, 4853, -1436, 5084, -1421, 5433, -1425, 5586, -1446, 5738, -1487, 5888, -1558, 6071, -1659, 6287, -2513, 7960, -2615, 8215, -2643, 8327, -2659, 8439, -2654, 8628,
  -2621, 8774, -2562, 8910, -2478, 9030, -2399, 9105, -2275, 9186, -2136, 9249, -1694, 9406, -1559, 9477, -1438, 9567, -1309, 9707, -1183, 9903, -1085, 10116, -1050, 10226, -1027, 10337,
  -1019, 10449, -1022, 10524, -1040, 10635, -1072, 10745, -1167, 10959, -1430, 11449, -1493, 11595, -1546, 11744, -1589, 11897, -1632, 12091, -1703, 12525, -1740, 12922, -1744, 13321, -1711, 13759,
  -1611, 14389, -1593, 14545, -1589, 14662, -1595, 14777, -1632, 14964, -1702, 15144, -1930, 15601, -2100, 16085, -2158, 16226, -2212, 16321, -2254, 16376, -2300, 16423, -2352, 16460, -2435, 16494,
  -2494, 16501, -2582, 16487, -2668, 16446, -2722, 16407, -2799, 16333, -3037, 16057, -3113, 15997, -3165, 15970, -3243, 15955, -3293, 15962, -3340, 15984, -3401, 16040, -3449, 16120, -3486, 16217,
  -3578, 16630, -3632, 16819, -3692, 16962, -3749, 17063, -3840, 17186, -3949, 17294, -4072, 17390, -4329, 17565, -4443, 17659, -4514, 17738, -4566, 17827, -4600, 17926, -4619, 18068, -4609, 18493,
  -4621, 18686, -4652, 18834, -4708, 18973, -4785, 19102, -5041, 19439, -5282, 19797, -5566, 20168, -5658, 20331, -5694, 20436, -5714, 20545, -5719, 20657, -5712, 20773, -5684, 20967, -5624, 21280,
  -5560, 21593, -5512, 21785, -5431, 22002, -5333, 22162, -5232, 22273, -4980, 22494, -4910, 22572, -4874, 22627, -4839, 22716, -4830, 22808, -4848, 22899, -4892, 22985, -4984, 23087, -5104, 23172,
  -5277, 23258, -5500, 23339, -5729, 23405, -5923, 23448, -6514, 23537, -6707, 23575, -7193, 23722, -7556, 23818, -7687, 23872, -7773, 23930, -7846, 24004, -7905, 24093, -7951, 24194, -7986, 24302,
  -8016, 24454, -8031, 24611, -8034, 24769, -8017, 25006, -7980, 25242, -7924, 25473, -7861, 25660, -7798, 25805, -7703, 25978, -7433, 26369, -7351, 26500, -7301, 26602, -7265, 26708, -7244, 26817,
  -7241, 26966, -7300, 27386, -7307, 27573, -7292, 27682, -7272, 27751, -7244, 27818, -7188, 27910, -7117, 27992, -7002, 28084, -6903, 28140, -6761, 28199, -6611, 28245, -6379, 28298, -5632, 28420,
  -5480, 28452, -5371, 28484, -5268, 28529, -5203, 28565, -5113, 28632, -4979, 28767, -4814, 28988, -4597, 29322, -4330, 29765, -4220, 29929, -4098, 30084, -3815, 30418, -3675, 30609, -3592, 30744,
  -3518, 30885, -3359, 31250, -3261, 31511, -3202, 31701, -3160, 31893, -3142, 32049, -3136, 32285, -3142, 32840, -3183, 33433, -3189, 33672, -3168, 34029, -3118, 34343, -3055, 34571, -2967, 34791,
  -2560, 35655, -2272, 36156, -2233, 36255, -2211, 36358, -2212, 36498, -2252, 36677, -2387, 37044, -2578, 37521, -2627, 37665, -2650, 37772, -2657, 37843, -2642, 37977, -2619, 38040, -2568, 38126,
  -2523, 38178, -2442, 38248, -2316, 38330, -1770, 38646, -1641, 38736, -1522, 38836, -1441, 38919, -1347, 39042, -1268, 39175, -1204, 39318, -1146, 39503, -1118, 39656, -1105, 39812, -1095, 40204,
  -1076, 40358, -1051, 40472, -994, 40659, -839, 41069, -776, 41257, -714, 41488, -617, 41915, -562, 42106, -496, 42293, -346, 42656, -279, 42879, -259, 42994, -244, 43150, -228, 43668,
  -210, 43947, -172, 44304, -128, 44620, -91, 44815, -37, 45004, 39, 45184, 118, 45317, 240, 45465, 388, 45585, 557, 45677, 740, 45746, 1202, 45870, 1785, 46001, 1940, 46022,
  2055, 46028, 2168, 46022, 2278, 46001, 2419, 45952, 2587, 45860, 2780, 45723, 3095, 45478, 3426, 45191, 3877, 44739, 4052, 44575, 4295, 44368, 4515, 44198, 4709, 44074, 4864, 44007,
  4920, 43994, 4990, 43992, 5023, 44002, 5048, 44032, 5041, 44074, 5001, 44122, 4908, 44190, 4661, 44342, 4535, 44433, 4387, 44563, 4227, 44737, 4107, 44895, 3996, 45060, 3342, 46114,
  3078, 46513, 2984, 46639, 2882, 46754, 2797, 46829, 2705, 46891, 2605, 46940, 2497, 46977, 2346, 47010, 2190, 47030, 1353, 47081, 476, 47152, -76, 47170, -222, 47183, -320, 47205,
  -403, 47244, -464, 47301, -492, 47349, -508, 47403, -511, 47495, -500, 47560, -470, 47662, -394, 47836, 45, 48727, 114, 48909, 149, 49058, 164, 49211, 161, 49367, 72, 50117,
  61, 50315, 65, 50513, 89, 50750, 197, 51498, 326, 52161, 356, 52434, 343, 52666, 246, 53163, 237, 53278, 241, 53392, 268, 53540, 320, 53682, 391, 53817, 526, 54039,
  570, 54130, 595, 54240, 585, 54308, 563, 54342, 532, 54365, 471, 54375, 423, 54365, 374, 54342, 275, 54263, 183, 54152, 82, 53989, -4, 53813, -55, 53667, -87, 53517,
  -97, 53364, -81, 53171, -27, 52863, -9, 52709, -8, 52556, -27, 52403, -89, 52179, -253, 51741, -396, 51172, -614, 50534, -671, 50303, -741, 49918, -794, 49744, -842, 49654,
  -882, 49604, -957, 49546, -1014, 49520, -1076, 49505, -1176, 49501, -1244, 49511, -1346, 49543, -1413, 49574, -1508, 49633, -1599, 49704, -1683, 49784, -1814, 49931, -2182, 50404, -2364, 50615,
  -2534, 50782, -2953, 51148, -3111, 51320, -3197, 51448, -3279, 51623, -3328, 51771, -3421, 52112, -3459, 52222, -3507, 52327, -3566, 52426, -3635, 52518, -3714, 52602, -3801, 52679, -3928, 52772,
  -4062, 52853, -4578, 53103, -4670, 53161, -4900, 53329, -4990, 53379, -5054, 53403, -5155, 53424, -5299, 53424, -5410, 53409, -5708, 53345, -5850, 53330, -5980, 53348, -6066, 53387, -6116, 53426,
  -6181, 53501, -6237, 53591, -6390, 53888, -6478, 54005, -6557, 54080, -6713, 54183, -7172, 54407, -7409, 54550, -7596, 54695, -7914, 54992, -8064, 55120, -8258, 55257, -8660, 55505, -8751, 55573,
  -8829, 55649, -8893, 55734, -8938, 55829, -8964, 55932, -8973, 56041, -8968, 56154, -8953, 56269, -8803, 56968, -8780, 57123, -8771, 57239, -8777, 57391, -8797, 57501, -8848, 57642, -8902, 57740,
  -8970, 57830, -9049, 57909, -9140, 57977, -9239, 58035, -9455, 58124, -10022, 58302, -10164, 58366, -10265, 58423, -10359, 58490, -10476, 58593, -10582, 58708, -10834, 59010, -10915, 59092, -11002, 59165,
  -11096, 59225, -11197, 59274, -11479, 59374, -11580, 59418, -11703, 59495, -11782, 59569, -11850, 59656, -11910, 59753, -12101, 60140, -12242, 60378, -12382, 60571, -12734, 61005, -12879, 61196, -13269, 61799,
  -13428, 62028, -13552, 62183, -13659, 62299, -13803, 62432, -14065, 62647, -14133, 62714, -14179, 62776, -14194, 62812, -14196, 62842, -14174, 62869, -14144, 62874, -14104, 62869, -14030, 62840, -13886, 62755,
  -13572, 62524, -13294, 62297, -13119, 62134, -12818, 61827, -12717, 61732, -12647, 61681, -12605, 61661, -12556, 61654, -12535, 61666, -12524, 61690, -12524, 61726, -12556, 61821, -12624, 61935, -12714, 62055,
  -13628, 63109, -13818, 63314, -13961, 63450, -14084, 63547, -14217, 63630, -14357, 63697, -14504, 63747, -14657, 63782, -14852, 63807, -15050, 63813, -15208, 63806, -15364, 63787, -15519, 63756, -15669, 63711,
  -15813, 63651, -15916, 63596, -16049, 63511, -16457, 63208, -16615, 63128, -16707, 63106, -16795, 63111, -16872, 63144, -16937, 63203, -16986, 63285, -17029, 63418, -17051, 63567, -17059, 63763, -17049, 64041,
  -17020, 64359, -16987, 64596, -16903, 65067, -16880, 65264, -16876, 65420, -16884, 65536, -16903, 65651, -16933, 65763, -17003, 65945, -17198, 66376, -17414, 67016, -17474, 67160, -17528, 67262, -17616, 67385,
  -17723, 67492, -17846, 67582, -18149, 67758, -18278, 67844, -18393, 67943, -18466, 68027, -18541, 68155, -18593, 68296, -18625, 68447, -18686, 68833, -18727, 68982, -18770, 69087, -18826, 69186, -18919, 69308,
  -19191, 69586, -19293, 69702, -19377, 69827, -19441, 69965, -19487, 70112, -19520, 70265, -19549, 70461, -19563, 70619, -19564, 70855, -19529, 71408, -19533, 71606, -19550, 71805, -19700, 72954, -19787, 73749,
  -19835, 74023, -19893, 74255, -20120, 74936, -20317, 75586, -20385, 75771, -20452, 75914, -20530, 76050, -20642, 76212, -21257, 76997, -21420, 77220, -21535, 77422, -21576, 77528, -21603, 77637, -21620, 77827,
  -21606, 78021, -21560, 78252, -21484, 78471, -21411, 78603, -21343, 78690, -21237, 78793, -20981, 79002, -20865, 79141, -20809, 79236, -20745, 79373, -20546, 79846, -20465, 80069, -20425, 80221, -20405, 80337,
  -20392, 80493, -20394, 80609, -20408, 80724, -20433, 80837, -20469, 80947, -20534, 81089, -20592, 81191, -20682, 81320, -20781, 81442, -20863, 81526, -20982, 81626, -21078, 81691, -21179, 81745, -21285, 81786,
  -21394, 81814, -21540, 81827, -21651, 81822, -21978, 81784, -22161, 81793, -22309, 81823, -22799, 81959, -22989, 81987, -23350, 82009, -23441, 82034, -23494, 82062, -23559, 82120, -23592, 82171, -23617, 82229,
  -23646, 82364, -23680, 82705, -23708, 82857, -23770, 83038, -23843, 83171, -23963, 83319, -24248, 83580, -24379, 83720, -24490, 83878, -24707, 84253, -24843, 84446, -25229, 84900, -25478, 85156, -25935, 85543,
  -26252, 85780, -26387, 85860, -26492, 85911, -26886, 86069, -27045, 86163, -27154, 86261, -27370, 86508, -27450, 86578, -27509, 86616, -27571, 86648, -27673, 86684, -28118, 86785, -28708, 86973, -28873, 87047,
  -28979, 87130, -29040, 87210, -29083, 87304, -29111, 87408, -29127, 87520, -29136, 87755, -29125, 88114, -29105, 88392, -29059, 88826, -29053, 88981, -29060, 89094, -29081, 89203, -29118, 89308, -29170, 89406,
  -29285, 89559, -29616, 89896, -29764, 90078, -29880, 90280, -30016, 90605, -30084, 90742, -30168, 90866, -30272, 90969, -30332, 91011, -30431, 91063, -30611, 91119, -30803, 91145, -31193, 91168, -31307, 91186,
  -31417, 91215, -31520, 91258, -31616, 91316, -31701, 91387, -31776, 91471, -31858, 91598, -31926, 91738, -31995, 91923, -32198, 92528, -32274, 92711, -32346, 92852, -32494, 93086, -32804, 93502, -32935, 93700,
  -33044, 93909, -33251, 94381, -33407, 94657, -33518, 94823, -33661, 95014, -33786, 95162, -33891, 95262, -33995, 95332, -34044, 95350, -34089, 95356, -34146, 95338, -34174, 95309, -34194, 95268, -34207, 95188,
  -34204, 95091, -34139, 94678, -34117, 94481, -34112, 94323, -34119, 94166, -34140, 94011, -34178, 93860, -34232, 93715, -34390, 93361, -34427, 93252, -34464, 93101, -34492, 92907, -34514, 92630, -34523, 92393,
  -34520, 92042, -34537, 91856, -34565, 91752, -34628, 91624, -34691, 91536, -34884, 91308, -34946, 91217, -35008, 91084, -35035, 90978, -35050, 90828, -35044, 90673, -34958, 90084, -34939, 89887, -34942, 89693,
  -34977, 89507, -35017, 89404, -35072, 89309, -35142, 89225, -35225, 89153, -35320, 89094, -35424, 89046, -35533, 89008, -35686, 88970, -35921, 88927, -36237, 88882, -38697, 88565, -39253, 88501, -39691, 88467,
  -40090, 88463, -40288, 88478, -40446, 88501, -40601, 88532, -40793, 88584, -41131, 88705, -41313, 88786, -41526, 88895, -41937, 89141, -44292, 90655, -44584, 90864, -44790, 91048, -44944, 91227, -45067, 91426,
  -45160, 91643, -45224, 91871, -45259, 92105, -45266, 92340, -45246, 92569, -45197, 92859
]


const cellSize = 40
const acceptedPrefixLength = 3000
// SRTM 30 m samples along QL.1 (OpenTopoData) along the extension, over
// Hải Vân Quan and down to the Lăng Cô approach. Values are resampled to the
// game arc length; sea-level northern datum is clamped at 9 m for a gentle terminus.
const observedProfile: [number, number][] = [
  [0, 128], [520, 149], [1040, 170], [1560, 196], [2080, 216], [2600, 242],
  [3120, 264], [3640, 290], [4160, 315], [4681, 343], [5201, 371], [5721, 404],
  [6241, 433], [6761, 451], [7281, 476], [7801, 466], [8321, 444], [8841, 418],
  [9361, 392], [9881, 367], [10401, 337], [10921, 303], [11441, 270], [11961, 242],
  [12481, 212], [13001, 184], [13522, 154], [14042, 130], [14562, 117], [15082, 94],
  [15602, 70], [16122, 46], [16642, 27], [17162, 12], [17682, 9]
]

const profileScale = 16650 / 17682

const profileAt = (s: number) => {
  s = clamp(s, 0, 17682) * profileScale
  if (s <= observedProfile[0][0]) return observedProfile[0][1]
  for (let i = 1; i < observedProfile.length; i++) {
    const [a, ya] = observedProfile[i - 1]
    const [b, yb] = observedProfile[i]
    if (s <= b) {
      // Smooth cubic sample so the longitudinal profile has continuous grade.
      const t = (s - a) / (b - a)
      const u = t * t * (3 - 2 * t)
      return lerp(ya, yb, u)
    }
  }
  return observedProfile[observedProfile.length - 1][1]
}

const profileGradeAt = (s: number) => (profileAt(s + 1) - profileAt(s - 1)) / 2

function legacyElevation(s: number) {
  return 16 + 0.053 * s + 6 * Math.sin(s / 440) + 3.5 * Math.sin(s / 175)
}

export function routeElevation(s: number) {
  if (s <= acceptedPrefixLength) return legacyElevation(Math.max(0, s))
  const join = legacyElevation(acceptedPrefixLength)
  const local = s - acceptedPrefixLength
  const measured = profileAt(local)
  if (local >= 3000) return measured
  // Cubic Hermite transition holds the accepted endpoint height and grade,
  // then eases into the measured SRTM profile by 6 km without a seam step.
  const t = local / 3000
  const p0 = join
  const p1 = profileAt(3000)
  const m0 = 0.062 * 3000
  const m1 = profileGradeAt(3000) * 3000
  const h00 = 2 * t ** 3 - 3 * t ** 2 + 1
  const h10 = t ** 3 - 2 * t ** 2 + t
  const h01 = -2 * t ** 3 + 3 * t ** 2
  const h11 = t ** 3 - t ** 2
  return h00 * p0 + h10 * m0 + h01 * p1 + h11 * m1
}

// Embedded at module load so diagnostics can quote the data source.
export const routeMetadata = {
  prefixLength: acceptedPrefixLength,
  dataSource: 'OpenStreetMap QL.1 Đèo Hải Vân way geometry (ODbL 1.0) + OpenTopoData SRTM 30 m elevation samples',
  summitDistance: 11500,
  summitElevation: 476,
  coastDesignation: 'Lăng Cô Bay / north-west approach',
}

export class Route {
  readonly length: number
  readonly step = 2
  readonly points: RoutePoint[] = []
  private readonly cells = new Map<string, number[]>()
  private readonly cellLookupRadius: number
  private readonly prefixCurve: CatmullRomCurve3
  private readonly prefixScale: number
  private readonly extensionX: number[]
  private readonly extensionZ: number[]
  private readonly extensionDistance: number[]
  private readonly extensionLength: number

  constructor() {
    this.prefixCurve = new CatmullRomCurve3(prefixControls.map(([x, z]) => new Vector3(x, 0, z)), false, 'centripetal')
    this.prefixCurve.arcLengthDivisions = 6000
    this.prefixCurve.updateArcLengths()
    this.prefixScale = acceptedPrefixLength / this.prefixCurve.getLength()
    this.extensionX = []
    this.extensionZ = []
    this.extensionDistance = []
    let total = 0
    for (let i = 0; i < extensionPolyline.length; i += 2) {
      const x = extensionPolyline[i] / 10
      const z = 2319 + extensionPolyline[i + 1] / 10
      if (i > 0) total += Math.hypot(x - this.extensionX[this.extensionX.length - 1], z - this.extensionZ[this.extensionZ.length - 1])
      this.extensionX.push(x)
      this.extensionZ.push(z)
      this.extensionDistance.push(total)
    }
    this.extensionLength = total
    this.length = Math.round((acceptedPrefixLength + total) / this.step) * this.step
    const count = Math.round(this.length / this.step)
    for (let i = 0; i <= count; i++) {
      const s = i * this.step
      let x: number, z: number, tangentX: number, tangentZ: number
      if (s <= acceptedPrefixLength) {
        const t = s / acceptedPrefixLength
        const p = this.prefixCurve.getPointAt(t)
        const tangent = this.prefixCurve.getTangentAt(t)
        x = p.x * this.prefixScale
        z = p.z * this.prefixScale
        tangentX = tangent.x
        tangentZ = tangent.z
      } else {
        const local = Math.min(total, s - acceptedPrefixLength)
        let lo = 0, hi = this.extensionDistance.length - 1
        while (hi - lo > 1) {
          const mid = (lo + hi) >> 1
          if (this.extensionDistance[mid] <= local) lo = mid
          else hi = mid
        }
        const span = Math.max(1e-6, this.extensionDistance[hi] - this.extensionDistance[lo])
        const t = clamp((local - this.extensionDistance[lo]) / span, 0, 1)
        x = lerp(this.extensionX[lo], this.extensionX[hi], t)
        z = lerp(this.extensionZ[lo], this.extensionZ[hi], t)
        const before = Math.max(0, lo - 1), after = Math.min(this.extensionX.length - 1, hi + 1)
        tangentX = this.extensionX[after] - this.extensionX[before]
        tangentZ = this.extensionZ[after] - this.extensionZ[before]
      }
      const tangentLength = Math.hypot(tangentX, tangentZ) || 1
      this.points.push({
        x, z, y: routeElevation(s),
        heading: Math.atan2(tangentX / tangentLength, tangentZ / tangentLength),
        grade: (routeElevation(s + 1) - routeElevation(s - 1)) / 2,
        curvature: 0,
      })
    }
    // Recompute headings over a wider chord in permanent route space. This
    // removes polyline vertex discontinuities while retaining the accepted
    // prefix headings, whose 2 m samples already pass through a smooth spline.
    for (let i = 0; i <= count; i++) {
      if (i * this.step <= acceptedPrefixLength) continue
      const before = this.points[Math.max(0, i - 2)]
      const after = this.points[Math.min(count, i + 2)]
      this.points[i].heading = Math.atan2(after.x - before.x, after.z - before.z)
    }
    this.cellLookupRadius = 104
    for (let i = 0; i < this.points.length; i++) {
      const before = this.points[Math.max(0, i - 1)]
      const after = this.points[Math.min(count, i + 1)]
      this.points[i].curvature = wrapAngle(after.heading - before.heading) / (i === 0 || i === count ? this.step : this.step * 2)
      if (i === count) break
      const p = this.points[i]
      for (let cx = Math.floor((p.x - this.cellLookupRadius) / cellSize); cx <= Math.floor((p.x + this.cellLookupRadius) / cellSize); cx++) {
        for (let cz = Math.floor((p.z - this.cellLookupRadius) / cellSize); cz <= Math.floor((p.z + this.cellLookupRadius) / cellSize); cz++) {
          const key = `${cx},${cz}`
          const values = this.cells.get(key)
          if (values) values.push(i)
          else this.cells.set(key, [i])
        }
      }
    }
  }

  sample(distance: number): RoutePoint {
    const index = clamp(distance, 0, this.length) / this.step
    const a = this.points[Math.floor(index)]
    const b = this.points[Math.min(this.points.length - 1, Math.floor(index) + 1)]
    const t = index % 1
    return {
      x: lerp(a.x, b.x, t), z: lerp(a.z, b.z, t), y: lerp(a.y, b.y, t),
      heading: a.heading + wrapAngle(b.heading - a.heading) * t,
      grade: lerp(a.grade, b.grade, t), curvature: lerp(a.curvature, b.curvature, t),
    }
  }

  rightEdge(s: number) {
    return 4.0 + 5.5 * smoothstep(2835, 2895, s)
  }

  at(distance: number, offset = 0): Vector3 {
    const point = this.sample(distance)
    return new Vector3(
      point.x + Math.cos(point.heading) * offset,
      point.y + 0.04 - Math.abs(offset) * 0.01,
      point.z - Math.sin(point.heading) * offset,
    )
  }

  nearest(x: number, z: number): RoadLocation {
    return this.findNearest(x, z, this.cells.get(`${Math.floor(x / cellSize)},${Math.floor(z / cellSize)}`))
  }

  private findNearest(x: number, z: number, candidates?: number[]): RoadLocation {
    let best = Infinity
    let bestIndex = 0
    const count = candidates?.length ?? this.points.length - 1
    for (let j = 0; j < count; j++) {
      const i = candidates ? candidates[j] : j
      const a = this.points[i]
      const b = this.points[i + 1]
      const dx = b.x - a.x
      const dz = b.z - a.z
      const t = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz), 0, 1)
      const ex = x - a.x - dx * t
      const ez = z - a.z - dz * t
      const distanceSquared = ex * ex + ez * ez
      if (distanceSquared < best) {
        best = distanceSquared
        bestIndex = i + t
      }
    }
    const distance = bestIndex * this.step
    const point = this.sample(distance)
    const offset = (x - point.x) * Math.cos(point.heading) - (z - point.z) * Math.sin(point.heading)
    return { distance, offset, point }
  }

  coastX(z: number): number {
    // Southern bay coastline (bay is east of the climb). North of the
    // watershed the terrain drops west towards Lăng Cô Bay and lagoon.
    if (z > 5700) {
      const westCoast = this.westCoastX(z)
      if (westCoast !== null) return westCoast
    }
    const point = this.atNorthing(z)
    return Math.max(95 - 0.018 * z + 34 * Math.sin(z / 260), point.x + 48)
  }

  westCoastX(z: number): number | null {
    if (z < 5400) return null
    const point = this.atNorthing(z)
    // The lagoon lies west of the winding descent, with an irregular shore.
    return Math.min(point.x - 155 - 36 * Math.sin(z / 310), -2600 - 180 * Math.sin(z / 520))
  }

  elevationAt(s: number) {
    return routeElevation(clamp(s, 0, this.length))
  }

  private atNorthing(z: number) {
    const points = this.points
    let lo = 0
    let hi = points.length - 1
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1
      if (points[mid].z < z) lo = mid
      else hi = mid
    }
    const a = points[lo]
    const b = points[hi]
    const t = clamp((z - a.z) / Math.max(0.01, b.z - a.z), 0, 1)
    return { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) }
  }

  terrainHeight(x: number, z: number): number {
    const crossSection = this.atNorthing(z)
    const coast = Math.max(95 - 0.018 * z + 34 * Math.sin(z / 260), crossSection.x + 48)
    const detail = 3.3 * Math.sin(x / 42 + z / 57) + 1.7 * Math.sin(z / 21 - x / 29)
    const upland = Math.max(0, crossSection.x - x)
    const seaFraction = clamp((x - crossSection.x) / (coast - crossSection.x), 0, 1)
    // The final turnout sits on a natural spur. Terrain beyond the rail
    // descends towards the bay so the lookout overlooks the sea.
    const end = this.points[this.points.length - 1]
    const endForward = (x - end.x) * Math.sin(end.heading) + (z - end.z) * Math.cos(end.heading)
    const endSide = (x - end.x) * Math.cos(end.heading) - (z - end.z) * Math.sin(end.heading)
    const endDescent = Math.min(crossSection.y * 0.84, Math.max(0, endForward - 4) * 1.42)
      * smoothstep(4, 11, endForward) * (1 - smoothstep(32, 155, Math.abs(endSide)))
      * smoothstep(end.z - 105, end.z - 18, z)
    const baseHeight = crossSection.y * (1 - 0.88 * smoothstep(0, -550, z)) - endDescent
    // Warped, interlocking spurs descend towards the sea, with narrower
    // drainage gullies incised along their folds. Keep broad relief well
    // outside the graded road corridor.
    const ridge = 0.38 + 0.15 * Math.sin(z / 220 + x / 420)
      + 0.09 * Math.sin(z / 85 - x / 130)
    const fold = z / 57 + x / 160 + 1.25 * Math.sin(z / 210 - x / 130)
    const ravine = 23 * Math.pow(Math.max(0, Math.cos(fold)), 6)
      + 9 * Math.pow(Math.max(0, Math.cos(z / 27 + x / 115 + Math.sin(z / 93))), 5)
    const roughness = 2.2 * Math.sin(x / 9 + z / 13)
      + 1.1 * Math.sin(x / 3.7 - z / 6.1 + Math.sin(z / 12))
    const hillHeight = baseHeight + upland * ridge
      + 55 * Math.sin(upland / 195) * smoothstep(12, 155, upland)
      + detail * smoothstep(12, 48, upland)
      + 30 * Math.sin(z / 260 + x / 175) * smoothstep(65, 270, upland)
      + (roughness - ravine) * smoothstep(24, 140, upland)
    const slopeHeight = Math.max(baseHeight * 0.14 * (1 - seaFraction),
      baseHeight * (1 - Math.pow(seaFraction, 0.9))
      + (detail * 0.45 + roughness * 0.8 - ravine * 0.19) * Math.sin(seaFraction * Math.PI))
    const natural = x > coast ? Math.max(-32, (coast - x) * 0.16)
      : x < crossSection.x ? hillHeight : slopeHeight
    const candidates = this.cells.get(`${Math.floor(x / cellSize)},${Math.floor(z / cellSize)}`)
    if (!candidates) return natural
    const location = this.findNearest(x, z, candidates)
    const { point, offset, distance } = location
    const radius = Math.hypot(x - point.x, z - point.z)
    const edge = offset > 0 ? this.rightEdge(distance) + 1.6 : 6.6
    const beyond = Math.max(0, Math.abs(offset) - edge)
    const seawardSlope = clamp(point.y / Math.max(35, this.coastX(point.z) - point.x)
      / Math.max(0.48, Math.cos(point.heading)), 0.12, 1.3)
    // Roadside cuts are interrupted by spurs of exposed weathered rock.
    // Relief starts beyond the drainage/shoulder, leaving the pavement
    // cross-section and the existing retaining-wall footprint intact.
    const cutPatch = Math.max(
      smoothstep(400, 470, distance) * (1 - smoothstep(580, 690, distance)),
      smoothstep(960, 1040, distance) * (1 - smoothstep(1170, 1240, distance)),
      smoothstep(1410, 1480, distance) * (1 - smoothstep(1630, 1760, distance)),
      smoothstep(2180, 2280, distance) * (1 - smoothstep(2420, 2520, distance)),
    );
    const cutToe = 3.1 + 1.15 * Math.sin(distance / 14) + 0.50 * Math.sin(distance / 4.7)
    const fractures = 1.55 * Math.sin(distance / 5.8 + beyond / 4.7 + Math.sin(distance / 13))
      + 0.84 * Math.sin(distance / 2.3 - beyond / 2.8)
    const cutHeight = offset < 0
      ? cutPatch * (6.5 + 2.5 * Math.sin(distance / 19) + Math.sin(distance / 6.4) + fractures)
        * smoothstep(cutToe, cutToe + 4.7 + 2.0 * Math.sin(distance / 11) ** 2, beyond)
        * (1 - 0.70 * smoothstep(9, 27, beyond))
      : 0
    const drainClearance = offset < 0
      ? 0.24 * smoothstep(4.15, 5.40, -offset) * (1 - smoothstep(6.3, 8.5, -offset))
      : 0
    const lookoutDrop = distance >= this.length - 0.1 ? endDescent : 0
    const local = point.y - 0.24 + beyond * (offset > 0 ? -seawardSlope : 0.65)
      + detail * smoothstep(7, 28, beyond) * 0.25
      + cutHeight + roughness * smoothstep(4, 21, beyond) * (offset < 0 ? 0.8 : 0.4)
      - drainClearance - lookoutDrop
    return lerp(local, natural, smoothstep(edge + 5, 72, radius))
  }
}
