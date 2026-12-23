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
const pic = (name, size, kind) => ({ name, size, kind });
// cameras that are the same for both cars: main menu (the Avant's), trailer assist, boot animation (middle: from the car's)
const MAIN = [[-0.5928, -0.02307, 0.80502, -0.21373], [0.12562, 0.98471, 0.12072, -0.87881], [0.79549, -0.17269, 0.58083, 24.29421]];
const TRAILER = { M: [[0, 0, -1, 0], [-0.77851, 0.62764, 0, 2.07155], [-0.62764, -0.77851, 0, 8.51785]], F: 1037.25, cx: 510, cy: 75 };
const BOOT = { M: [[0, 0, 1, 0], [0.11909, 0.99288, 0, -0.86839], [0.99288, -0.11909, 0, 13.60033]], F: 1643.02, cx: 246, cy: 183 };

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
    // the pictures of the car on the other screens
    pictures: {
      MAINWIZARD: [pic('decorators/AU491/mw_B9_AVANT.png', [331, 173], 'main')],
      MEKKA_COMPASS: [pic('mekka_car_492.png', [141, 117], 'rear')],
      OPS: [pic('perspective/ops_car_au492.png', [111, 189], 'top'),
        pic('liegend/ops_car_au492.png', [286, 128], 'top'), pic('ops_car_au492.png', [102, 227], 'top')],
      ARA: [pic('ara_car_backdrop_b9avant_g22.png', [1024, 440], 'ara')],
    },
    menu: { scale: 1, dx: 0, dy: 0 },                        // how the main menu picture lies compared to the Avant's
    views: {                                 // the pictures' cameras, see carpics.js
      MAINWIZARD0: { M: MAIN, F: 1419.41, cx: 165.5, cy: 86.5 },
      MEKKA_COMPASS0: { M: [[0.0004, 0.00151, -1, 0.00093], [-0.12156, 0.99258, 0.00145, -0.91559], [-0.99258, -0.12156, -0.00058, 27.88246]],
        F: 1315.38, cx: 70.5, cy: 58.5 },
      OPS0: { M: [[-0.00006, 0.00069, -1, -0.00635], [-0.7026, 0.71158, 0.00053, -0.24382], [-0.71158, -0.7026, -0.00044, 19.9673]],
        F: 694.51, cx: 55.5, cy: 94.5 },
      OPS1: { M: [[0.99997, 0.00788, 0.00237, -0.00324], [0.00245, -0.01024, -0.99994, 0.01602], [0.00786, -0.99992, 0.01026, 20.80861]],
        F: 803.03, cx: 143.0, cy: 64.0, side: true },
      OPS2: { M: [[0.00316, -0.10682, -0.99427, 0.09107], [-0.99999, -0.00065, -0.0031, 0.00621], [0.00032, -0.99428, 0.10682, 29.80055]],
        F: 915.12, cx: 51.0, cy: 113.5 },
      ARA0: TRAILER, boot: BOOT,
    },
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
      MAINWIZARD: [pic('decorators/AU491/mw_B9_lIMO.png', [330, 168], 'main')],
      MEKKA_COMPASS: [pic('mekka_car_491.png', [141, 117], 'rear')],
      OPS: [pic('perspective/ops_car_au491.png', [111, 190], 'top'),
        pic('liegend/ops_car_au491.png', [288, 128], 'top'), pic('ops_car_au491.png', [102, 227], 'top')],
      ARA: [pic('ara_car_backdrop_b9_g22.png', [1024, 440], 'ara')],
    },
    menu: { scale: 0.99, dx: 0.9, dy: -3.7 },                        // how the main menu picture lies compared to the Avant's
    views: {                                 // the pictures' cameras, see carpics.js
      MAINWIZARD0: { M: MAIN, F: 1405.22, cx: 164.745, cy: 81.935 },
      MEKKA_COMPASS0: { M: [[0.00116, -0.00065, -1, -0.00071], [-0.12007, 0.99277, -0.00079, -0.90576], [-0.99277, -0.12007, -0.00107, 25.52697]],
        F: 1200.09, cx: 70.5, cy: 58.5 },
      OPS0: { M: [[0.00057, 0.00024, -1, -0.00487], [-0.70083, 0.71333, -0.00023, -0.19995], [-0.71333, -0.70083, -0.00058, 17.84711]],
        F: 621.04, cx: 55.5, cy: 95.0 },
      OPS1: { M: [[0.99992, -0.01289, 0.00015, 0.00069], [0.00015, 0.00061, -1, 0.00263], [-0.01289, -0.99992, -0.00062, 25.99214]],
        F: 1015.48, cx: 144.0, cy: 64.0, side: true },
      OPS2: { M: [[-0.00049, -0.06295, -0.99802, 0.04035], [-0.99984, 0.01773, -0.00063, 0.00838], [-0.01773, -0.99786, 0.06295, 35.06826]],
        F: 1079.74, cx: 51.0, cy: 113.5 },
      ARA0: TRAILER, boot: BOOT,
    },
  },
};
for (const m of Object.values(MODELS)) {
  m.files = Object.keys(m.sums);
  m.bootFiles = Object.values(m.boot);
}
