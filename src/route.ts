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
export const rightEdgeWidth = (s: number) =>
  4.0 + 5.5 * smoothstep(2835, 2895, s) * (1 - smoothstep(3050, 3210, s))
const hash2 = (x: number, y: number) => {
  let n = Math.imul(Math.floor(x), 374761393) + Math.imul(Math.floor(y), 668265263)
  n = Math.imul(n ^ (n >>> 13), 1274126177)
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295
}
const noise = (x: number, y: number) => {
  const ix = Math.floor(x), iy = Math.floor(y)
  const fx = x - ix, fy = y - iy
  const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy)
  return lerp(lerp(hash2(ix, iy), hash2(ix + 1, iy), ux), lerp(hash2(ix, iy + 1), hash2(ix + 1, iy + 1), ux), uy)
}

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
  -148, 0, 514, 449, 671, 572, 800, 699, 812, 714, 916, 861, 972, 989, 994, 1087, 997, 1107, 1000, 1167,
  979, 1305, 918, 1431, 882, 1479, 869, 1494, 798, 1565, 670, 1661, 384, 1845, 306, 1907, 224, 1994, 167, 2076,
  123, 2166, 115, 2185, 6, 2528, -39, 2639, -93, 2746, -172, 2862, -184, 2878, -302, 3014, -472, 3182, -1002, 3640,
  -1017, 3653, -1110, 3758, -1163, 3843, -1173, 3860, -1213, 3951, -1247, 4067, -1417, 4848, -1436, 5088, -1421, 5427, -1425, 5587,
  -1448, 5745, -1485, 5880, -1557, 6067, -1658, 6285, -2513, 7959, -2616, 8219, -2644, 8336, -2658, 8435, -2654, 8615, -2652, 8635,
  -2622, 8771, -2566, 8900, -2557, 8917, -2476, 9032, -2404, 9101, -2388, 9112, -2270, 9188, -2124, 9253, -1691, 9408, -1567, 9473,
  -1550, 9484, -1438, 9567, -1316, 9700, -1304, 9715, -1185, 9900, -1084, 10118, -1049, 10233, -1028, 10331, -1019, 10450, -1023, 10530,
  -1039, 10629, -1072, 10744, -1169, 10964, -1434, 11457, -1489, 11586, -1543, 11736, -1587, 11890, -1631, 12085, -1702, 12520, -1740, 12918,
  -1744, 13318, -1711, 13757, -1611, 14389, -1593, 14548, -1589, 14668, -1595, 14767, -1597, 14787, -1632, 14964, -1705, 15150, -1928, 15597,
  -2101, 16088, -2154, 16217, -2163, 16235, -2213, 16322, -2249, 16370, -2290, 16413, -2305, 16427, -2354, 16461, -2428, 16491, -2448, 16496,
  -2487, 16500, -2507, 16499, -2586, 16485, -2658, 16451, -2675, 16441, -2724, 16405, -2796, 16336, -3031, 16064, -3046, 16050, -3109, 16001,
  -3161, 15972, -3239, 15956, -3279, 15960, -3298, 15964, -3334, 15981, -3350, 15993, -3394, 16034, -3407, 16049, -3448, 16118, -3484, 16211,
  -3576, 16621, -3630, 16813, -3692, 16961, -3751, 17066, -3834, 17178, -3847, 17193, -3947, 17292, -4073, 17390, -4321, 17559, -4444, 17661,
  -4511, 17735, -4562, 17821, -4570, 17839, -4596, 17915, -4601, 17934, -4619, 18073, -4609, 18493, -4622, 18692, -4651, 18829, -4711, 18978,
  -4782, 19098, -5036, 19432, -5282, 19797, -5562, 20162, -5651, 20319, -5660, 20337, -5692, 20431, -5714, 20549, -5719, 20649, -5712, 20769,
  -5684, 20967, -5624, 21281, -5560, 21594, -5511, 21788, -5434, 21995, -5425, 22012, -5330, 22165, -5236, 22269, -4981, 22493, -4914, 22568,
  -4880, 22617, -4871, 22635, -4842, 22709, -4838, 22729, -4830, 22809, -4846, 22887, -4852, 22906, -4888, 22977, -4899, 22993, -4980, 23082,
  -4995, 23095, -5110, 23175, -5271, 23255, -5497, 23338, -5727, 23404, -5922, 23448, -6516, 23537, -6712, 23576, -7190, 23721, -7558, 23819,
  -7687, 23872, -7770, 23928, -7841, 23999, -7853, 24014, -7907, 24098, -7949, 24189, -7986, 24303, -8017, 24460, -8031, 24619, -8034, 24759,
  -8018, 24999, -7981, 25236, -7925, 25469, -7861, 25659, -7798, 25806, -7701, 25981, -7440, 26359, -7354, 26495, -7301, 26602, -7263, 26716,
  -7245, 26814, -7241, 26954, -7242, 26974, -7300, 27390, -7307, 27570, -7290, 27689, -7273, 27746, -7243, 27820, -7191, 27905, -7126, 27982,
  -7112, 27996, -7003, 28083, -6898, 28142, -6750, 28202, -6616, 28243, -6382, 28297, -5632, 28420, -5476, 28453, -5380, 28481, -5270, 28528,
  -5200, 28567, -5120, 28627, -5105, 28640, -4978, 28768, -4811, 28993, -4593, 29328, -4335, 29757, -4224, 29923, -4101, 30080, -3816, 30416,
  -3675, 30610, -3591, 30746, -3517, 30888, -3357, 31255, -3259, 31517, -3200, 31708, -3162, 31884, -3143, 32043, -3136, 32283, -3142, 32843,
  -3182, 33421, -3189, 33661, -3168, 34021, -3119, 34337, -3056, 34568, -2967, 34791, -2558, 35659, -2278, 36145, -2269, 36163, -2233, 36256,
  -2212, 36354, -2212, 36493, -2250, 36669, -2256, 36688, -2387, 37045, -2573, 37509, -2625, 37660, -2651, 37778, -2656, 37837, -2655, 37857,
  -2642, 37976, -2622, 38033, -2613, 38051, -2572, 38119, -2560, 38135, -2520, 38180, -2445, 38246, -2311, 38333, -1774, 38644, -1643, 38735,
  -1520, 38838, -1437, 38924, -1352, 39035, -1341, 39052, -1269, 39173, -1204, 39318, -1145, 39509, -1120, 39647, -1105, 39807, -1095, 40206,
  -1074, 40365, -1053, 40463, -995, 40654, -840, 41066, -777, 41255, -714, 41487, -617, 41916, -561, 42108, -494, 42297, -349, 42648,
  -279, 42878, -259, 42996, -244, 43155, -228, 43675, -209, 43954, -171, 44312, -126, 44629, -93, 44806, -39, 44999, 39, 45183,
  121, 45320, 235, 45459, 250, 45473, 390, 45586, 548, 45672, 566, 45680, 734, 45744, 1198, 45869, 1783, 46001, 1942, 46022,
  2061, 46028, 2161, 46022, 2279, 46001, 2411, 45955, 2430, 45946, 2587, 45860, 2783, 45721, 3099, 45475, 3431, 45186, 3869, 44747,
  4043, 44583, 4287, 44375, 4508, 44203, 4609, 44138, 4622, 44129, 4636, 44126, 4651, 44125, 4666, 44127, 4681, 44130, 4695, 44135,
  4708, 44143, 4720, 44152, 4730, 44162, 4739, 44174, 4746, 44187, 4751, 44201, 4754, 44216, 4756, 44231, 4755, 44246, 4752, 44260,
  4747, 44274, 4740, 44287, 4731, 44300, 4721, 44310, 4709, 44319, 4696, 44327, 4661, 44342, 4531, 44436, 4381, 44569, 4233, 44731,
  4220, 44746, 4111, 44890, 3999, 45055, 3345, 46109, 3080, 46509, 2985, 46638, 2878, 46757, 2803, 46823, 2705, 46891, 2596, 46943,
  2502, 46975, 2346, 47010, 2187, 47030, 1348, 47081, 471, 47152, -68, 47170, -228, 47184, -325, 47207, -397, 47241, -413, 47253,
  -457, 47294, -469, 47310, -489, 47344, -508, 47401, -511, 47481, -510, 47501, -500, 47560, -472, 47656, -392, 47840, 41, 48719,
  113, 48905, 149, 49061, 164, 49220, 161, 49360, 72, 50115, 61, 50315, 65, 50515, 90, 50754, 195, 51486, 325, 52153,
  356, 52432, 342, 52671, 246, 53162, 237, 53282, 241, 53382, 243, 53401, 268, 53539, 324, 53689, 389, 53813, 524, 54035,
  568, 54125, 573, 54144, 595, 54242, 586, 54301, 578, 54319, 567, 54336, 553, 54349, 537, 54361, 518, 54367, 479, 54374,
  459, 54373, 420, 54364, 384, 54347, 367, 54336, 274, 54261, 184, 54154, 79, 53983, 0, 53822, -54, 53671, -87, 53515,
  -96, 53375, -96, 53355, -81, 53176, -27, 52860, -9, 52701, -8, 52561, -27, 52403, -92, 52172, -253, 51741, -394, 51178,
  -614, 50535, -671, 50302, -739, 49928, -744, 49908, -791, 49755, -798, 49737, -846, 49649, -884, 49603, -947, 49554, -964, 49543,
  -1019, 49519, -1077, 49505, -1177, 49501, -1236, 49510, -1256, 49515, -1351, 49545, -1405, 49570, -1508, 49633, -1602, 49707, -1688, 49790,
  -1821, 49940, -2177, 50398, -2360, 50610, -2530, 50779, -2952, 51147, -3114, 51324, -3192, 51440, -3202, 51458, -3278, 51621, -3328, 51773,
  -3424, 52120, -3456, 52214, -3506, 52324, -3567, 52427, -3639, 52523, -3708, 52595, -3797, 52676, -3926, 52770, -4063, 52853, -4584, 53107,
  -4669, 53160, -4895, 53325, -4982, 53375, -5000, 53383, -5056, 53404, -5154, 53424, -5294, 53424, -5413, 53408, -5707, 53345, -5846, 53330,
  -5965, 53346, -5984, 53350, -6057, 53383, -6074, 53393, -6120, 53431, -6185, 53507, -6238, 53592, -6384, 53877, -6394, 53894, -6479, 54006,
  -6551, 54074, -6567, 54087, -6718, 54185, -7167, 54405, -7407, 54549, -7597, 54696, -7918, 54996, -8071, 55125, -8267, 55263, -8659, 55504,
  -8755, 55577, -8826, 55646, -8887, 55726, -8897, 55743, -8939, 55834, -8964, 55931, -8972, 56030, -8973, 56050, -8968, 56150, -8953, 56269,
  -8802, 56973, -8782, 57112, -8772, 57231, -8777, 57391, -8795, 57489, -8800, 57509, -8847, 57640, -8906, 57745, -8966, 57825, -9050, 57910,
  -9147, 57981, -9233, 58032, -9455, 58124, -10027, 58304, -10155, 58362, -10260, 58420, -10358, 58489, -10478, 58595, -10586, 58713, -10829, 59004,
  -10913, 59090, -11005, 59167, -11090, 59221, -11197, 59274, -11480, 59374, -11572, 59414, -11589, 59424, -11707, 59499, -11780, 59567, -11854, 59662,
  -11906, 59747, -12102, 60141, -12245, 60382, -12386, 60576, -12726, 60995, -12872, 61186, -13263, 61790, -13423, 62020, -13547, 62177, -13655, 62295,
  -13802, 62431, -13894, 62507, -13908, 62513, -13917, 62525, -13924, 62538, -13930, 62552, -13933, 62566, -13935, 62581, -13934, 62596, -13932, 62610,
  -13927, 62624, -13920, 62638, -13912, 62650, -13902, 62661, -13891, 62671, -13879, 62679, -13865, 62685, -13851, 62689, -13836, 62691, -13821, 62691,
  -13807, 62690, -13792, 62686, -13779, 62680, -13766, 62672, -13575, 62527, -13296, 62299, -13121, 62136, -12911, 61922, -12890, 61900, -12863, 61888,
  -12833, 61883, -12803, 61885, -12789, 61889, -12761, 61902, -12738, 61921, -12721, 61945, -12709, 61973, -12705, 62003, -12705, 62018, -12708, 62033,
  -12718, 62061, -12735, 62086, -13629, 63110, -13820, 63316, -13965, 63453, -14091, 63551, -14210, 63626, -14354, 63695, -14505, 63747, -14661, 63783,
  -14860, 63807, -15039, 63813, -15199, 63806, -15358, 63788, -15515, 63757, -15668, 63711, -15816, 63649, -15922, 63592, -16056, 63506, -16458, 63208,
  -16618, 63127, -16696, 63109, -16716, 63107, -16796, 63111, -16869, 63143, -16929, 63196, -16942, 63211, -16983, 63280, -16990, 63298, -17027, 63412,
  -17051, 63570, -17059, 63770, -17048, 64050, -17019, 64369, -16985, 64606, -16904, 65059, -16881, 65258, -16876, 65418, -16884, 65537, -16904, 65656,
  -16936, 65771, -17009, 65958, -17198, 66377, -17416, 67021, -17470, 67150, -17525, 67257, -17618, 67387, -17717, 67486, -17732, 67499, -17845, 67581,
  -18139, 67752, -18273, 67840, -18394, 67944, -18460, 68020, -18471, 68036, -18542, 68157, -18590, 68288, -18595, 68307, -18624, 68444, -18688, 68839,
  -18725, 68974, -18769, 69086, -18829, 69190, -18914, 69301, -19193, 69588, -19297, 69709, -19376, 69825, -19443, 69970, -19484, 70104, -19519, 70260,
  -19549, 70458, -19563, 70617, -19564, 70857, -19529, 71416, -19534, 71616, -19549, 71795, -19699, 72945, -19786, 73741, -19834, 74017, -19892, 74250,
  -20119, 74933, -20316, 75583, -20385, 75771, -20453, 75916, -20533, 76055, -20647, 76219, -21252, 76990, -21417, 77216, -21536, 77424, -21578, 77537,
  -21602, 77634, -21620, 77833, -21607, 78012, -21561, 78248, -21482, 78475, -21414, 78597, -21341, 78692, -21241, 78790, -20978, 79006, -20863, 79144,
  -20812, 79230, -20744, 79375, -20550, 79836, -20468, 80061, -20426, 80216, -20406, 80334, -20392, 80493, -20395, 80613, -20410, 80732, -20431, 80830,
  -20437, 80849, -20468, 80944, -20534, 81090, -20594, 81194, -20686, 81325, -20774, 81433, -20857, 81520, -20979, 81624, -21078, 81691, -21184, 81747,
  -21278, 81783, -21393, 81814, -21533, 81826, -21653, 81822, -21971, 81785, -21991, 81785, -22150, 81792, -22170, 81795, -22307, 81823, -22789, 81956,
  -22809, 81960, -22987, 81987, -23346, 82009, -23443, 82035, -23495, 82063, -23555, 82116, -23567, 82132, -23589, 82166, -23613, 82221, -23619, 82240,
  -23644, 82357, -23679, 82695, -23707, 82853, -23772, 83042, -23839, 83164, -23851, 83181, -23964, 83320, -24245, 83577, -24381, 83723, -24495, 83887,
  -24706, 84251, -24844, 84447, -25233, 84904, -25484, 85161, -25927, 85536, -26247, 85776, -26384, 85858, -26492, 85911, -26882, 86067, -27037, 86158,
  -27053, 86170, -27157, 86264, -27367, 86505, -27442, 86571, -27458, 86583, -27509, 86616, -27562, 86643, -27580, 86651, -27675, 86684, -28123, 86787,
  -28695, 86969, -28713, 86975, -28859, 87041, -28877, 87050, -28972, 87124, -28985, 87138, -29034, 87202, -29044, 87219, -29085, 87310, -29111, 87407,
  -29127, 87526, -29136, 87766, -29125, 88105, -29106, 88385, -29059, 88822, -29053, 88982, -29061, 89102, -29080, 89200, -29121, 89313, -29167, 89401,
  -29287, 89561, -29610, 89889, -29762, 90075, -29881, 90283, -30013, 90597, -30083, 90740, -30161, 90856, -30174, 90872, -30274, 90970, -30340, 91015,
  -30428, 91062, -30600, 91116, -30619, 91120, -30798, 91144, -31197, 91169, -31315, 91188, -31412, 91214, -31523, 91260, -31608, 91311, -31624, 91323,
  -31701, 91387, -31768, 91462, -31780, 91477, -31856, 91595, -31926, 91739, -31996, 91926, -32200, 92533, -32277, 92717, -32341, 92842, -32490, 93079,
  -32800, 93496, -32933, 93696, -33044, 93909, -33253, 94385, -33411, 94663, -33523, 94829, -33667, 95021, -33783, 95159, -33884, 95255, -33900, 95268,
  -33983, 95324, -34000, 95334, -34037, 95348, -34077, 95354, -34096, 95354, -34134, 95342, -34151, 95332, -34165, 95318, -34177, 95302, -34194, 95266,
  -34207, 95187, -34203, 95087, -34138, 94672, -34117, 94474, -34112, 94314, -34121, 94154, -34139, 94015, -34178, 93860, -34234, 93710, -34389, 93363,
  -34428, 93250, -34465, 93094, -34493, 92896, -34513, 92637, -34523, 92397, -34520, 92037, -34537, 91858, -34563, 91761, -34570, 91743, -34623, 91635,
  -34633, 91618, -34691, 91536, -34885, 91307, -34941, 91225, -34951, 91207, -35009, 91080, -35034, 90983, -35050, 90824, -35043, 90664, -34959, 90090,
  -34939, 89891, -34942, 89691, -34976, 89514, -34981, 89495, -35018, 89402, -35068, 89316, -35080, 89300, -35144, 89223, -35220, 89158, -35321, 89094,
  -35430, 89044, -35544, 89005, -35680, 88972, -35916, 88928, -36232, 88883, -38692, 88566, -39248, 88502, -39687, 88467, -40087, 88463, -40286, 88478,
  -40445, 88501, -40602, 88532, -40795, 88585, -41134, 88706, -41316, 88788, -41530, 88897, -41941, 89144, -44297, 90658, -44589, 90868, -44783, 91042,
  -44797, 91056, -44940, 91223, -45067, 91426, -45161, 91647, -45225, 91878, -45258, 92096, -45259, 92116, -45266, 92336, -45245, 92575, -45198, 92851
]


const cellSize = 40
const acceptedPrefixLength = 3000
// SRTM 30 m samples (OpenTopoData) along QL.1 from the old 3 km endpoint,
// over Háº£i VÃ¢n Quan, and down to the LÄƒng CÃ´ approach. Distances are metres
// along the surveyed extension. The first sample is anchored to the accepted
// 174.6 m endpoint; the northern approach lands at 9 m.
const extensionSurveyLength = 16842
// SRTM 30 m samples (OpenTopoData) resampled south to north along QL.1
// and lightly Gaussian-smoothed. Anchored at the accepted 174.6 m endpoint,
// with the Lăng Cô approach meeting a 9 m coastal datum. The 200 m control
// table is interpolated and smoothed at module load so the sampled profile has
// continuous grade and stays under a 9% maximum.
const observedProfile: [number, number][] = [
  [0, 174.6], [200, 182.5], [400, 190.38], [600, 195.39], [800, 198.2], [1000, 201.72],
  [1200, 207.5], [1400, 213.5], [1600, 220.1], [1800, 226.71], [2000, 234.41], [2200, 243.5],
  [2400, 251.88], [2600, 257.7], [2800, 263.02], [3000, 271.92], [3200, 283.89], [3400, 294.07],
  [3600, 299.7], [3800, 305.23], [4000, 315.62], [4200, 328.3], [4400, 340.29], [4600, 351.29],
  [4800, 361.37], [5000, 366.9], [5200, 371.74], [5400, 381.73], [5600, 396.39], [5800, 409.56],
  [6000, 416.7], [6200, 424.45], [6400, 439.11], [6600, 455.1], [6800, 471.02], [7000, 475.07],
  [7200, 473.93], [7400, 462.98], [7600, 449.52], [7800, 439.02], [8000, 431.39], [8200, 422.48],
  [8400, 410], [8600, 397.24], [8800, 390.42], [9000, 386.58], [9200, 379.26], [9400, 366.2],
  [9600, 352.49], [9800, 337.4], [10000, 322.21], [10200, 308.1], [10400, 294.71], [10600, 283.13],
  [10800, 276.5], [11000, 269.95], [11200, 256.19], [11400, 240.2], [11600, 224.21], [11800, 209.72],
  [12000, 198.31], [12200, 187.9], [12400, 177.78], [12600, 164.08], [12800, 148.11], [13000, 133.19],
  [13200, 131.51], [13400, 131.37], [13600, 126.18], [13800, 117.89], [14000, 108.79], [14200, 98.6],
  [14400, 88.2], [14600, 78.5], [14800, 68.89], [15000, 57.89], [15200, 45.51], [15400, 34.33],
  [15600, 27.71], [15800, 21.9], [16000, 16.1], [16200, 10.73], [16400, 9.01], [16600, 9],
  [16800, 9], [16842, 9]
]

const profileStep = 2
const profileSamples: number[] = (() => {
  const count = Math.round(extensionSurveyLength / profileStep) + 1
  const raw = new Float64Array(count)
  let segment = 1
  for (let i = 0; i < count; i++) {
    const s = i * profileStep
    while (segment < observedProfile.length - 1 && observedProfile[segment][0] < s) segment++
    const [a, ya] = observedProfile[segment - 1]
    const [b, yb] = observedProfile[segment]
    raw[i] = lerp(ya, yb, clamp((s - a) / (b - a), 0, 1))
  }
  for (let pass = 0; pass < 3; pass++) {
    const previous = raw.slice()
    for (let i = 2; i < count - 2; i++) {
      raw[i] = (previous[i - 2] + 4 * previous[i - 1] + 6 * previous[i] + 4 * previous[i + 1] + previous[i + 2]) / 16
    }
    raw[0] = observedProfile[0][1]
    raw[count - 1] = observedProfile[observedProfile.length - 1][1]
  }
  return Array.from(raw)
})()

const profileAt = (s: number) => {
  const index = clamp(s, 0, extensionSurveyLength) / profileStep
  const a = Math.floor(index)
  const b = Math.min(profileSamples.length - 1, a + 1)
  return lerp(profileSamples[a], profileSamples[b], index - a)
}

function legacyElevation(s: number) {
  return 16 + 0.053 * s + 6 * Math.sin(s / 440) + 3.5 * Math.sin(s / 175)
}

const blendLength = 3000

export function routeElevation(s: number) {
  if (s <= acceptedPrefixLength) return legacyElevation(Math.max(0, s))
  const local = s - acceptedPrefixLength
  const measured = profileAt(local)
  if (local >= blendLength) return measured
  // Cubic Hermite transition preserves the accepted endpoint height and
  // grade, then eases into the surveyed SRTM profile by 6 km.
  const t = local / blendLength
  const p0 = legacyElevation(acceptedPrefixLength)
  const p1 = profileAt(blendLength)
  const m1 = ((profileAt(blendLength + 1) - profileAt(blendLength - 1)) / 2) * blendLength
  const h00 = 2 * t ** 3 - 3 * t ** 2 + 1
  const h10 = t ** 3 - 2 * t ** 2 + t
  const h01 = -2 * t ** 3 + 3 * t ** 2
  const h11 = t ** 3 - t ** 2
  return h00 * p0 + h10 * 0.062 * blendLength + h01 * p1 + h11 * m1
}

// Embedded at module load so diagnostics can quote the data source.
export const routeMetadata = {
  prefixLength: acceptedPrefixLength,
  dataSource: 'OpenStreetMap QL.1 Đèo Hải Vân way geometry (ODbL 1.0) + OpenTopoData SRTM 30 m elevation samples',
  summitDistance: 10002,
  summitElevation: 475,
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
    // The accepted Milestone 02 lookout widens the seaward shoulder at
    // 2835-2895 m, then tapers back to the regular 4 m lane after the pull-out.
    return rightEdgeWidth(s)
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

  // Parameter-space coastal reference points derived from the surveyed
  // alignment. The southern bay lies east of the climb; beyond the watershed
  // (z > 5,400 m) the ground falls west towards Lăng Cô Bay and its lagoon.
  private routeXAtZ(z: number): number {
    let bestX = this.points[0].x
    let bestErr = Infinity
    const stride = 10
    for (let i = 0; i < this.points.length; i += stride) {
      const p = this.points[i]
      const next = this.points[Math.min(this.points.length - 1, i + stride)]
      if (z >= Math.min(p.z, next.z) && z <= Math.max(p.z, next.z)) {
        const t = clamp((z - p.z) / Math.max(0.01, next.z - p.z), 0, 1)
        return lerp(p.x, next.x, t)
      }
      const err = Math.abs(p.z - z)
      if (err < bestErr) { bestErr = err; bestX = p.x }
    }
    return bestX
  }

  // Smooth, route-relative coast reference: the southern Đà Nẵng Bay shore
  // is east of the climb, with the Lăng Cô lagoon shore west of the descent.
  coastX(z: number): number {
    const ridge = this.routeXAtZ(z)
    if (z > 5400) {
      const west = this.westCoastX(z)
      if (west !== null) return west
    }
    return Math.max(95 - 0.018 * z + 34 * Math.sin(z / 260), ridge + 48)
  }

  westCoastX(z: number): number | null {
    if (z < 5400) return null
    const ridge = this.routeXAtZ(z)
    // The lagoon lies west of the winding descent, with an irregular shore.
    return Math.min(ridge - 155 - 36 * Math.sin(z / 310), -2600 - 180 * Math.sin(z / 520))
  }

  elevationAt(s: number) {
    return routeElevation(clamp(s, 0, this.length))
  }

  // Reference point at a given northing along the surveyed alignment.
  // A monotonic binary search is invalid on the winding mountain road, so the
  // nearest point in plan is used and its local gradient sets the cross-slope.
  private atNorthing(z: number) {
    let best = this.points[0]
    let bestDistance = Infinity
    for (let i = 0; i < this.points.length; i += 10) {
      const p = this.points[i]
      const distance = Math.abs(p.z - z)
      if (distance < bestDistance) {
        bestDistance = distance
        best = p
      }
    }
    return { x: best.x, y: best.y, heading: best.heading }
  }

  terrainHeight(x: number, z: number): number {
    const crossSection = this.atNorthing(z)
    const coast = this.coastX(z)
    const detail = 3.3 * Math.sin(x / 42 + z / 57) + 1.7 * Math.sin(z / 21 - x / 29)
    const upland = Math.max(0, crossSection.x - x)
    const seaFraction = clamp((x - crossSection.x) / (Math.max(1, coast - crossSection.x)), 0, 1)
    const baseHeight = crossSection.y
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
    // Roadside cuts recur in irregular bands along the full alignment,
    // separated by open sky, spurs and drainage gaps. Deterministic noise
    // keeps the accepted Milestone 02 cuts and adds new cliff sections.
    const cutWindow = smoothstep(390, 470, distance) * (1 - smoothstep(600, 700, distance))
      + smoothstep(940, 1030, distance) * (1 - smoothstep(1190, 1280, distance))
      + smoothstep(1400, 1490, distance) * (1 - smoothstep(1650, 1780, distance))
      + smoothstep(2150, 2260, distance) * (1 - smoothstep(2440, 2550, distance))
      + 0.9 * smoothstep(5100, 5400, distance) * (1 - smoothstep(5800, 6100, distance))
      + 0.85 * smoothstep(7050, 7350, distance) * (1 - smoothstep(7650, 7950, distance))
      + 0.8 * smoothstep(12300, 12600, distance) * (1 - smoothstep(13100, 13400, distance))
      + 0.75 * smoothstep(17200, 17500, distance) * (1 - smoothstep(17900, 18200, distance))
    const cutPatch = clamp(cutWindow * (0.55 + 0.65 * noise(distance / 410, 4.7)), 0, 1)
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
    const lookoutDrop = 0
    const local = point.y - 0.24 + beyond * (offset > 0 ? -seawardSlope : 0.65)
      + detail * smoothstep(7, 28, beyond) * 0.25
      + cutHeight + roughness * smoothstep(4, 21, beyond) * (offset < 0 ? 0.8 : 0.4)
      - drainClearance - lookoutDrop
    return lerp(local, natural, smoothstep(edge + 5, 72, radius))
  }
}


