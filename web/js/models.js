// The cars the customizer knows. All of them are in the same firmware (MHI2Q_ER_AUG22_P5092_MU1329) on every MMI. The code finds
// everything in a car's files by name; here are the names, the originals' checksums and what was measured in the pictures.

// Pictures of the car menu's pages that contain bits of Audi's silver car (left-hand drive): [what to do, outline].
//   cut    take it out: the 3D car behind the picture shows
//   light  take only the light out, the shading stays
//   trim   cut, dark: chrome trim, for the black optic only: taken out, or made black
//   paint  the paint's colour (where the picture covers the 3D car, or shows a part that it does not have)
// The ready-made look (tools/build_au492_mod.py) leaves them as they are. These pages have the same picture in both cars.
const DOORS = {
  'Overlays_AU491/HUD.png': [['paint', [[205, 372], [268, 338], [330, 372], [530, 482], [205, 482]]]],     // door
  'Overlays_AU491/nightvision.png': [['cut', [[132, 246], [139, 244], [160, 242], [160, 264], [132, 264]]]],  // hood
  'Overlays_AU491/laneAssist.png': [['cut', [[50, 162], [75, 162], [75, 193], [50, 193]]]],                 // mirror
  'Overlays_AU491/umluft.png': [['light', [[-4, 26], [10, 28], [24, 38], [44, 49], [60, 58], [56, 66], [30, 60], [-4, 50]]]],   // door
  'Overlays_AU491/zentralverriegelung.png': [['trim', [[180, 90], [272, 90], [272, 144], [180, 144]]]],     // grille with rings
};
const TRAILER = { areas: [[[280, 104], [745, 104], [745, 140], [280, 140]]], chrome: [[478, 0, 548, 32]] };
const pic = (name, size, kind, notPaint) => ({ name, size, kind, notPaint });

export const MODELS = {
  AU492: {
    id: 'AU492', key: 'avant', label: 'A4 Avant', tried: true,          // tried in a car
    sums: {       // the five files, in the installer's order
      MEKKA_COMPASS_AU492: '94882add6a0fd8868cd9a9ed7a74d04c7ec1863fc02d7f79b66d81f7db01efdb',
      OPS_AU492: 'a20910067f4e7b56e4b4843faedeb488bd6cda2918c0b10bf56cf9537cfe56a9',
      ARA_AU492: '855f1ce3c4d5dc0600aed4f1ee63fd1bc5c0d8cb9e9ea0d71cb2c2e1b175c46b',
      CARMENU_AU492: '9f218ed70c5608857b677989610db9e411e436a54948cbcba6bf65e8e34be91f',
      MAINWIZARD_AU492: '68d312736968af37d683f37d8df040ec48a9ad389e3752c6422eb9f6b2d999af',
    },
    boot: { a4: 'A4_avant_NavigationPlus', quattro: 'A4_avant_quattro_NavigationPlus' },
    bootSums: { A4_avant_NavigationPlus: 'e32fb21b6e5090d074f6868b05003c72c3d90cd57aa1a3e0f05c2be857db3e1c',
      A4_avant_quattro_NavigationPlus: '4f94bf4561dba8cdbb5105ddf4a1b0818dfcea75a7540804df870a9be44b407a' },
    // the 3D model
    meshes: { Exterior: 'AU492_Exterior', Glas: 'AU492_Glas', Interior: 'AU492_Interior', Tires: 'AU492_Tires', Reflection: 'AU492_Reflection' },
    images: { ATLAS: 'Car_Tex/AU492_Atlas_BW.png', ATLAS_RGB: 'Car_Tex/AU492_Atlas_RGB.png' },
    nodes: ['AU492', 'AU492_RHD'].flatMap((p) => ['Exterior', 'Glas', 'Interior'].map((n) => `/Prefabs/${p}/b9/Au492/${n}`)),      // lowered
    clips: { AdBlue: 'AdBlue_492' },              // the page has two camera positions, one for each car
    keep: [[795, 1025, 1288, 1230], [1362, 1186, 1500, 1234], [1208, 1246, 1310, 1308]],      // body texture (of 1500): headlight, its picture from above, badge
    doors: { ...DOORS,
      'Overlays_AU492/Belegung_Lenkradtaste_AU492.png': [
        ['light', [[240, 314], [260, 320], [400, 337], [500, 357], [645, 387], [645, 482], [240, 482]]],        // door
        ['light', [[560, 45], [645, 40], [645, 74], [560, 82]]],                                                // roof
        ['dark', [[333, 303], [345, 305], [400, 319], [500, 339], [600, 359], [628, 364], [642, 350], [646, 362],
          [633, 377], [600, 370], [500, 350], [400, 329], [340, 314]]]],                                        // window trim
      'Overlays_AU492/SideAssist_492.png': [
        ['cut', [[205, 125], [285, 125], [285, 150], [205, 140]]], ['cut', [[240, 300], [372, 300], [372, 322], [240, 322]]],   // hood, rear
        ['cut', [[150, 143], [167, 143], [167, 166], [150, 166]]], ['cut', [[336, 243], [350, 243], [350, 257], [336, 257]]]],  // mirror
      'Overlays_AU492/AdBLue_AU492.png': [['trim', [[-6, -6], [260, -6], [260, 20], [-6, 20]]],                 // roof rail
        ['paint', [[154, 108], [156, 98], [163, 80], [174, 80], [174, 112], [162, 130], [154, 130], [154, 119], [159, 112]]]],      // fuel flap
      'Overlays_AU492/Sitze_AU492.png': [['trim', [[133, -6], [260, -6], [260, 20], [133, 16]]],                // roof rail
        ['cut', [[15, 54], [27, 47], [33, 40], [66, 23], [75, 23], [75, 30], [56, 37], [38, 47], [28, 57], [22, 62], [15, 62]]]],   // pillar
    },
    // the pictures: what is not painted in them (pixels): glass, grille, lamps, tyres, bumper bottoms. `chrome`: boxes
    // around rings and badges, there only the bright pixels are left out.
    pictures: {
      MAINWIZARD: [pic('decorators/AU491/mw_B9_AVANT.png', [331, 173], 'main', { areas: [
      [[21, 39], [34, 25], [45, 18.5], [62, 17.5], [85, 19.5], [103, 23], [113, 29], [121, 38], [129, 53], [139, 70], [130, 69], [124, 58.5], [116, 56.5], [106, 60], [82, 54], [40, 43.5]],
      [[123, 29], [160, 23], [208, 18], [232, 34], [256, 55], [235, 59.5], [200, 62], [149, 70.5], [138, 53]],
      [[256, 121], [255.5, 114], [260, 108], [275, 106], [314, 97.5], [319, 104], [318, 125], [314, 136], [310, 139], [264, 146], [259, 132]],
      [[201, 102.5], [254, 106], [246, 118], [209, 117.5]], [[311, 96], [331, 87.5], [331, 105], [317.5, 106]],
      [[203, 150], [209, 139], [240, 138], [248, 150]], [[318, 125], [327, 117], [328, 126], [318, 137]]] })],
      MEKKA_COMPASS: [pic('mekka_car_492.png', [141, 117], 'rear', { areas: [
      [[21, 37], [27, 19], [112, 19], [119, 38], [117, 44], [95, 44], [60, 43], [23, 43]],
      [[15, 37], [27, 14], [24, 24], [17, 38]], [[113, 14], [125, 37], [122, 38], [116, 24]],
      [[0, 20], [15, 20], [15, 31], [0, 31]], [[126, 20], [141, 20], [141, 31], [126, 31]],
      [[0, 93.5], [141, 93.5], [141, 117], [0, 117]]], chrome: [[60, 49, 81, 59], [25, 66, 37, 74]] })],
      OPS: [pic('perspective/ops_car_au492.png', [111, 189], 'top', { areas: [
      [[14, 33], [22, 26], [55, 23.5], [88, 26], [97, 32], [90, 39], [55, 37], [22, 40]],
      [[12, 37], [21, 42], [22, 118], [15, 133], [11, 134], [12, 90]], [[99, 37], [90, 42], [89, 118], [96, 133], [100, 134], [99, 90]],
      [[24, 125], [55, 128], [87, 125], [90, 148], [55, 153], [20, 150]],
      [[20, 121], [24, 126], [20, 150], [14, 148]], [[91, 121], [87, 126], [91, 150], [97, 148]],
      [[15, 181], [96, 181], [96, 189], [15, 189]]], chrome: [[46, 160, 65, 168]] }),
        pic('liegend/ops_car_au492.png', [286, 128], 'top', { areas: [
      [[85, 19], [124, 26], [122, 60], [125, 99], [84, 109], [73, 86], [70, 62], [74, 36]],
      [[88, 15], [110, 13], [160, 15], [235, 18], [250, 20], [225, 25], [130, 25]],
      [[88, 111], [130, 102], [225, 102], [250, 106], [225, 109], [160, 112], [110, 113]],
      [[248, 25], [268, 23], [279, 45], [280, 64], [279, 85], [270, 104], [250, 98], [261, 90], [262, 35]]] }),
        pic('ops_car_au492.png', [102, 227], 'top', { areas: [
      [[14, 68], [28, 59], [52, 56.5], [74, 58], [88, 66], [81, 99], [52, 96], [21, 99]],
      [[13, 72], [20, 100], [22, 130], [22, 190], [17, 192], [13, 160], [11, 110]], [[89, 72], [82, 100], [80, 130], [80, 190], [85, 192], [89, 160], [91, 110]],
      [[24, 196], [28, 203], [52, 206], [75, 203], [79, 196], [83, 212], [52, 220], [20, 212]]] })],
      ARA: [pic('ara_car_backdrop_b9avant_g22.png', [1024, 440], 'ara', TRAILER)],
    },
    menu: { w: 331, h: 173, scale: 1, dx: 0, dy: 0 },      // main menu picture: size, and how it lies compared to the Avant's
  },

  AU491: {
    id: 'AU491', key: 'sedan', label: 'A4 sedan', tried: false,
    sums: {
      MEKKA_COMPASS_AU491: '07365d364e83e6cdc01599734919abdc0ac14b1b618ebfc5bd1bf56db43e1851',
      OPS_AU491: 'b1f0bc9ee135fd88047922456aa6f2d90d753b0fc08790eb4295813ae7b072e0',
      ARA_AU491: 'e1ade055d465a0675058c0f6760bdf4d73ee2dfa8f5dd5c94d9aa18988e56a7d',
      CARMENU_AU491: '5f3e6e82c059b839061089594c62fc255a136b400245f77b566081433e6839a2',
      MAINWIZARD_AU491: '5427468fbd17f98596656a322c85f6fb23522db1f5a78a47b189517c6cfa68ce',
    },
    boot: { a4: 'A4_NavigationPlus', quattro: 'A4_quattro_NavigationPlus' },
    bootSums: { A4_NavigationPlus: 'e21641490f3ae1c3951afa54db5640a6eb058d52cde86d04093c19ff848b4f5f',
      A4_quattro_NavigationPlus: 'ab410373c46d6cf546698319b6df46155fe996f1a9c061179636c41c83a0122a' },
    meshes: { Exterior: 'AU491_Exterior', Glas: 'AU491_Glas', Interior: 'AU491_Interior_x1', Tires: 'AU491_Tires', Reflection: 'AU491_ReflModel' },
    images: { ATLAS: 'Car_Tex/AU491_Atlas_BW.png', ATLAS_RGB: 'Car_Tex/AU491_Atlas_RGB.png' },
    nodes: ['AU491', 'AU491_RHD'].flatMap((p) => ['Exterior', 'Glas', 'Interior'].map((n) => `/Prefabs/${p}/Q7/Au491/AU491_${n}`)),
    keep: [[795, 1025, 1288, 1230], [1364, 1051, 1500, 1102], [1208, 1246, 1310, 1308]],      // where the Avant has the second one, the sedan has its boot lid
    doors: { ...DOORS,                       // its pictures of the seats and the steering wheel have no silver car in them
      'Overlays_AU491/sideAssist.png': [
        ['cut', [[205, 125], [285, 125], [285, 150], [205, 140]]], ['cut', [[253, 340], [357, 340], [357, 352], [253, 352]]],        // hood, bumper
        ['cut', [[150, 143], [167, 143], [167, 166], [150, 166]]],                                                                   // mirror
        ['cut', [[222, 253], [234, 253], [234, 281], [222, 281]]], ['cut', [[361, 299], [373, 299], [373, 315], [361, 315]]]],       // pillar, tail
      'Overlays_AU491/adblue.png': [['paint', [[154, 80], [156, 70], [163, 52], [174, 52], [174, 84], [162, 102], [154, 102], [154, 91], [159, 84]]]],   // fuel flap
    },
    pictures: {
      MAINWIZARD: [pic('decorators/AU491/mw_B9_lIMO.png', [330, 168], 'main', { areas: [
        [[35, 36], [45, 26], [55, 18.5], [65, 15.5], [78, 15.5], [92, 17.5], [105, 22], [114, 29], [123, 41], [130, 53], [137, 64.5], [128, 63], [127, 57], [122, 51], [117, 51], [105, 55], [80, 49]],
        [[122.7, 25], [159.3, 19.1], [206.8, 14.1], [230.6, 30], [254.3, 50.8], [233.6, 55.2], [198.9, 57.7], [148.4, 66.1], [137.5, 48.8]],
        [[254.3, 116.1], [253.8, 109.2], [258.3, 103.2], [273.1, 101.2], [311.8, 92.8], [316.7, 99.3], [315.7, 120], [311.8, 130.9], [307.8, 133.9], [262.3, 140.8], [257.3, 127]],
        [[199.9, 97.8], [252.4, 101.2], [244.4, 113.1], [207.8, 112.6]],
        [[308.8, 91.3], [328.6, 82.9], [328.6, 100.2], [315.2, 101.2]],
        [[201.9, 144.8], [207.8, 133.9], [238.5, 132.9], [246.4, 144.8]],
        [[315.7, 120], [324.6, 112.1], [325.6, 121], [315.7, 131.9]]] })],
      MEKKA_COMPASS: [pic('mekka_car_491.png', [141, 117], 'rear', { areas: [
        [[22, 36], [30, 14], [111, 14], [119, 36], [70, 37]], [[0, 20], [15, 20], [15, 31], [0, 31]], [[126, 20], [141, 20], [141, 31], [126, 31]],
        [[0, 93.5], [141, 93.5], [141, 117], [0, 117]]], chrome: [[60, 47, 81, 55], [28, 64, 40, 70]] })],
      OPS: [pic('perspective/ops_car_au491.png', [111, 190], 'top', { areas: [
        [[17, 32], [25, 27], [55, 24], [85, 27], [93, 32], [89, 40], [55, 37], [22, 40]], [[22, 96], [88, 96], [94, 130], [55, 136], [17, 132]],
        [[14, 36], [21, 42], [22, 80], [19, 97], [11, 120], [11, 90], [12, 60]], [[96, 36], [90, 42], [89, 80], [92, 97], [100, 120], [100, 90], [99, 60]],
        [[15, 183], [96, 183], [96, 190], [15, 190]]], chrome: [[48, 159, 63, 165]] }),
      pic('liegend/ops_car_au491.png', [288, 128], 'top', { areas: [
        [[85, 17], [125, 25], [121, 60], [125, 99], [85, 109], [76, 88], [71, 62], [75, 36]], [[88, 14.5], [160, 15], [233, 18], [205, 25], [170, 26], [130, 24]],
        [[88, 111], [130, 101], [165, 101], [205, 103], [233, 109], [160, 112], [110, 113]], [[218, 30], [252, 25], [258, 40], [260, 64], [258, 88], [252, 102], [219, 99], [223, 64]]] }),
      pic('ops_car_au491.png', [102, 227], 'top', { areas: [
        [[14, 67], [28, 59], [52, 56.5], [74, 58], [87, 67], [80, 99], [52, 95.5], [21, 99]], [[12, 68], [20, 100], [20, 165], [15, 183], [12, 160], [11, 110]],
        [[90, 68], [81, 100], [81, 165], [86, 183], [89, 160], [90, 110]], [[23, 171], [50, 175], [78, 171], [81, 197], [50, 204], [21, 197]]] })],
      ARA: [pic('ara_car_backdrop_b9_g22.png', [1024, 440], 'ara', TRAILER)],
    },
    menu: { w: 330, h: 168, scale: 0.99, dx: 0.9, dy: -3.7 },
  },
};
for (const m of Object.values(MODELS)) {
  m.files = Object.keys(m.sums);
  m.bootFiles = Object.values(m.boot);
}
