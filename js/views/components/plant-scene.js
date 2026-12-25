/*
 * PlantScene 植物场景（首页与设置页共用）
 * 5 个品种 × 4 个阶段 × 4 种状态。五个品种现均用手绘 WebP（本地素材，随包离线可用），
 * 本文件保留内联 SVG 绘制骨架作为素材缺失时的兜底：品种决定叶形与花，阶段决定茎高与叶数，
 * 状态只挂 CSS 类（颜色与垂头都交给样式层）。不引字体、不发网络请求。
 */
(function (global) {
  'use strict';

  var C = (global.CHealth = global.CHealth || {});
  var dom = C.utils.dom;

  var STAGES = ['seed', 'sprout', 'bud', 'bloom'];
  var STAGE_LABEL = { seed: '种子', sprout: '幼苗', bud: '花苞', bloom: '盛开' };
  var CONDITIONS = ['healthy', 'thirsty', 'sick', 'wilted'];
  var CONDITION_LABEL = { healthy: '健康', thirsty: '口渴', sick: '生病', wilted: '枯萎' };
  var PLANTS = ['sunflower', 'pothos', 'succulent', 'mint', 'daisy'];
  var PLANT_LABEL = { sunflower: '向日葵', pothos: '绿萝', succulent: '多肉', mint: '薄荷', daisy: '雏菊' };

  /* 各阶段的茎顶高度：种子不抽茎，只在土面露出一点芽 */
  var TOP = {
    sunflower: { seed: 104, sprout: 76, bud: 50, bloom: 30 },
    pothos: { seed: 104, sprout: 74, bud: 48, bloom: 30 },
    mint: { seed: 104, sprout: 72, bud: 46, bloom: 28 },
    daisy: { seed: 104, sprout: 76, bud: 52, bloom: 34 }
  };

  var LEAF_COUNT = { seed: 0, sprout: 2, bud: 4, bloom: 6 };

  function num(value) {
    return Math.round(value * 10) / 10;
  }

  function normalizeType(value) {
    return PLANTS.indexOf(value) >= 0 ? value : 'sunflower';
  }

  function normalizeStage(value) {
    return STAGES.indexOf(value) >= 0 ? value : 'seed';
  }

  function normalizeCondition(value) {
    return CONDITIONS.indexOf(value) >= 0 ? value : 'healthy';
  }

  function stem(x, bottom, top, width) {
    return (
      '<path class="plant__stem" d="M' + num(x) + ' ' + num(bottom) + 'V' + num(top) + '" ' +
      'stroke-width="' + num(width) + '"/>'
    );
  }

  /* 心形叶：原点在叶柄，向左上方展开；dir 为 -1 时镜像到另一侧 */
  function heartLeaf(x, y, scale, dir) {
    var sx = dir < 0 ? -scale : scale;
    return (
      '<path class="plant__leaf" d="M0 0C-11-2-18-11-17-22c10-1 17 8 17 20Z" ' +
      'transform="translate(' + num(x) + ' ' + num(y) + ') scale(' + num(sx) + ' ' + num(scale) + ')"/>'
    );
  }

  /*
   * 细长叶：雏菊与薄荷用，叶片更瘦，避免和心形叶混在一起。
   * round 版带叶脉与尖头，适合成对的薄荷叶；tilt 让叶片从「水平横放」转开一点，
   * 否则同一株上等大的横向叶片会叠成「一串硬币」。
   */
  function slimLeaf(x, y, scale, dir, round, tilt) {
    var sx = dir < 0 ? -scale : scale;
    var shape = round
      ? 'M0 0C-8-2-13-9-11-16C-5-16 0-8 0 0Z'
      : 'M0 0C-5-4-7-14-4-22C0-16 2-8 0 0Z';
    var inner = '<path class="plant__leaf" d="' + shape + '"/>';
    if (round) inner += '<path class="plant__vein" d="M0-1C-3-5-5-9-6-12"/>';
    return (
      '<g transform="translate(' + num(x) + ' ' + num(y) + ') rotate(' + num(tilt || 0) + ')">' +
      '<g transform="scale(' + num(sx) + ' ' + num(scale) + ')">' + inner + '</g></g>'
    );
  }

  /* 向日葵花盘：12 片花瓣绕中心排布 */
  function sunflowerHead(x, y, radius) {
    var petals = '';
    for (var i = 0; i < 12; i += 1) {
      petals +=
        '<ellipse class="plant__petal" cx="0" cy="' + num(-radius * 0.86) + '" rx="' + num(radius * 0.3) +
        '" ry="' + num(radius * 0.58) + '" transform="rotate(' + i * 30 + ')"/>';
    }
    return (
      '<g transform="translate(' + num(x) + ' ' + num(y) + ')">' + petals +
      '<circle class="plant__core" r="' + num(radius * 0.5) + '"/></g>'
    );
  }

  function daisyHead(x, y, radius) {
    var petals = '';
    for (var i = 0; i < 9; i += 1) {
      petals +=
        '<ellipse class="plant__petal plant__petal--pale" cx="0" cy="' + num(-radius * 0.82) + '" rx="' +
        num(radius * 0.28) + '" ry="' + num(radius * 0.6) + '" transform="rotate(' + i * 40 + ')"/>';
    }
    return (
      '<g transform="translate(' + num(x) + ' ' + num(y) + ')">' + petals +
      '<circle class="plant__core" r="' + num(radius * 0.32) + '"/></g>'
    );
  }

  function budHead(x, y, scale) {
    return (
      '<g transform="translate(' + num(x) + ' ' + num(y) + ')">' +
      '<ellipse class="plant__bud" cx="0" cy="' + num(-4 * scale) + '" rx="' + num(6 * scale) +
      '" ry="' + num(9 * scale) + '"/></g>'
    );
  }

  /* 薄荷的小穗：三朵浅紫小花叠在顶端 */
  function mintSpike(x, y) {
    return (
      '<g class="plant__petal plant__petal--pale" transform="translate(' + num(x) + ' ' + num(y) + ')">' +
      '<circle cx="0" cy="0" r="3.2"/><circle cx="-3.6" cy="-7" r="2.8"/>' +
      '<circle cx="3.4" cy="-10" r="2.6"/></g>'
    );
  }

  function sunflower(stage) {
    var top = TOP.sunflower[stage];
    if (stage === 'seed') return '<g class="plant__crown">' + heartLeaf(90, 106, 0.7, -1) + heartLeaf(90, 106, 0.7, 1) + '</g>';
    var markup = '<g class="plant__crown">' + stem(90, 108, top, 3.2);
    markup += heartLeaf(90, 94, 1.12, -1) + heartLeaf(90, 86, 1.12, 1);
    if (stage !== 'sprout') {
      markup += heartLeaf(90, 74, 0.94, -1) + heartLeaf(90, 66, 0.94, 1);
    }
    if (stage === 'bud') markup += budHead(90, top - 4, 0.95);
    if (stage === 'bloom') markup += sunflowerHead(90, top - 2, 15);
    return markup + '</g>';
  }

  function pothos(stage) {
    var top = TOP.pothos[stage];
    if (stage === 'seed') return '<g class="plant__crown">' + heartLeaf(90, 106, 0.72, -1) + heartLeaf(90, 106, 0.72, 1) + '</g>';
    var markup = '<g class="plant__crown">' + stem(90, 108, top, 2.2);
    markup += heartLeaf(89, 98, 1.05, -1) + heartLeaf(91, 90, 1.05, 1);
    if (stage !== 'sprout') {
      markup += heartLeaf(89, 78, 1.12, -1) + heartLeaf(91, 70, 1.12, 1);
    }
    if (stage === 'bud') {
      markup += heartLeaf(90, 58, 0.78, -1) + heartLeaf(90, 54, 0.78, 1) + budHead(90, top, 0.7);
    }
    if (stage === 'bloom') {
      /* 绿萝开花不常见，盛开时呈现「新叶舒展 + 一点浅色花」 */
      markup += heartLeaf(90, 58, 0.86, -1) + heartLeaf(90, 52, 0.86, 1);
      markup += '<circle class="plant__petal plant__petal--pale" cx="90" cy="' + num(top) + '" r="4.4"/>';
    }
    return markup + '</g>';
  }

  /*
   * 多肉没有高茎，画的是莲座：每层 5 片肥厚叶，绕中心均匀放射，
   * 层与层之间错开 36° 并逐层收小，越往里越嫩。
   */
  function succulent(stage) {
    var rings = { seed: 1, sprout: 2, bud: 3, bloom: 3 }[stage];
    var markup = '<g class="plant__crown">';
    for (var r = 0; r < rings; r += 1) {
      var scale = 1.15 - r * 0.22;
      var offset = r * 36;
      for (var i = 0; i < 5; i += 1) {
        markup +=
          '<ellipse class="plant__leaf plant__leaf--alt" cx="0" cy="' + num(-15 * scale) +
          '" rx="' + num(5.4 * scale) + '" ry="' + num(14 * scale) +
          '" transform="translate(90 106) rotate(' + (offset + i * 72) + ')"/>';
      }
    }
    if (stage === 'bud') {
      markup += '<ellipse class="plant__bud" cx="90" cy="84" rx="4.4" ry="6.4"/>';
    }
    if (stage === 'bloom') {
      markup +=
        '<path class="plant__stem" d="M90 96V70" stroke-width="2"/>' +
        daisyHead(90, 64, 7.5);
    }
    return markup + '</g>';
  }

  /*
   * 一对对生叶：左叶顺时针、右叶逆时针各转 tilt，
   * 逐层减小尺寸并加大倾角，薄荷的「轮生」层次才出得来。
   */
  function oppositePair(x, y, scale, tilt) {
    return slimLeaf(x, y, scale, -1, true, tilt) + slimLeaf(x, y, scale, 1, true, -tilt);
  }

  function mint(stage) {
    var top = TOP.mint[stage];
    if (stage === 'seed') {
      return '<g class="plant__crown">' + oppositePair(90, 106, 0.72, 14) + '</g>';
    }
    var markup = '<g class="plant__crown">' + stem(90, 108, top, 2.4);
    markup += oppositePair(90, 99, 1.16, 9);
    markup += oppositePair(90, 84, 0.98, 18);
    if (stage === 'bud') {
      markup += oppositePair(90, 66, 0.8, 27) + budHead(90, top, 0.6);
    }
    if (stage === 'bloom') {
      markup += oppositePair(90, 66, 0.82, 27) + mintSpike(90, top + 4);
    }
    return markup + '</g>';
  }

  function daisy(stage) {
    var top = TOP.daisy[stage];
    if (stage === 'seed') return '<g class="plant__crown">' + slimLeaf(90, 106, 0.72, -1) + slimLeaf(90, 106, 0.72, 1) + '</g>';
    var markup = '<g class="plant__crown">' + stem(90, 108, top, 1.9);
    markup += slimLeaf(90, 98, 1, -1) + slimLeaf(90, 98, 1, 1);
    if (stage !== 'sprout') {
      markup += slimLeaf(90, 82, 0.88, -1) + slimLeaf(90, 82, 0.88, 1);
    }
    if (stage === 'bud') markup += budHead(90, top, 0.8);
    if (stage === 'bloom') markup += daisyHead(90, top - 2, 14);
    return markup + '</g>';
  }

  var PAINTERS = {
    sunflower: sunflower,
    pothos: pothos,
    succulent: succulent,
    mint: mint,
    daisy: daisy
  };

  /* 花盆永远在最上层，茎的起点被盆沿挡住才不露线头 */
  function pot() {
    return (
      '<ellipse class="plant__shadow" cx="90" cy="152" rx="50" ry="7.5"/>' +
      '<ellipse class="plant__soil" cx="90" cy="106" rx="34" ry="5"/>' +
      '<path class="plant__pot" d="M54 111h72l-7 38H61Z"/>' +
      '<rect class="plant__rim" x="49" y="102" width="82" height="11" rx="5.5"/>'
    );
  }

  function markupFor(plantType, stage) {
    var painter = PAINTERS[normalizeType(plantType)] || PAINTERS.sunflower;
    /* 以画面中心 (90, 85) 放大 1.18 倍：同一份路径在卡片里更饱满，不必重画坐标 */
    return '<g transform="translate(-15.3 -15.3) scale(1.18)">' + painter(normalizeStage(stage)) + pot() + '</g>';
  }

  /*
   * 插画素材：五个品种全部改用手绘 WebP（tools/build-assets.mjs 由 plantsfigures/ 生成），
   * 下面的内联 SVG 只作素材缺失时的兜底。
   *
   * 素材只有六张：seed / sprout / bud / bloom / sick / wilted。
   * 其中 sick、wilted 是整株的异常形态，覆盖阶段；thirsty 没有独立素材，
   * 沿用当前阶段图，由 CSS 降饱和表现「有点渴但还撑得住」，不另造一张假图。
   */
  var ART_PLANTS = { sunflower: true, succulent: true, pothos: true, mint: true, daisy: true };
  var ART_CONDITIONS = { sick: true, wilted: true };

  /*
   * 品种选择器图标：三张成熟态图既供设置页选择器，也与各自花园 bloom 同源
   * （icon 为 400px、bloom 为 560px）。保留独立入口是因为 probe-fixes 断言这三个路径。
   */
  var ART_ICONS = {
    pothos: 'assets/plants/pothos-icon.webp',
    mint: 'assets/plants/mint-icon.webp',
    daisy: 'assets/plants/daisy-icon.webp'
  };

  function iconSrc(plantType) {
    return ART_ICONS[normalizeType(plantType)] || null;
  }

  /* 品种图标：有插画就用插画，没有就退回 SVG 的成熟态 */
  function icon(plantType, className) {
    var src = iconSrc(plantType);
    if (src) {
      return dom.el('img', {
        class: 'plant-picker__sprite plant-picker__img' + (className ? ' ' + className : ''),
        src: src,
        alt: '',
        decoding: 'async'
      });
    }
    return sprite(plantType, 'bloom', 'healthy', 'plant-picker__sprite');
  }

  function artSrc(plantType, stage, condition) {
    var type = normalizeType(plantType);
    if (!ART_PLANTS[type]) return null;
    var key = ART_CONDITIONS[normalizeCondition(condition)] ? normalizeCondition(condition) : normalizeStage(stage);
    return 'assets/plants/' + type + '-' + key + '.webp';
  }

  function describe(plantType, stage, condition) {
    var type = normalizeType(plantType);
    var key = normalizeStage(stage);
    /* 阶段名按品种取：开花品种是花苞 / 盛开，观叶与多肉是长叶 / 繁茂 */
    var stageText = C.entities && C.entities.garden && C.entities.garden.stageLabelFor
      ? C.entities.garden.stageLabelFor(type, key)
      : STAGE_LABEL[key];
    return (
      '一盆' + CONDITION_LABEL[normalizeCondition(condition)] + '的' +
      PLANT_LABEL[type] + '，处于' + stageText + '阶段'
    );
  }

  /* 纯图形：设置页的 48px 缩略图也用它，保证与首页是同一套画法 */
  function sprite(plantType, stage, condition, className) {
    var src = artSrc(plantType, stage, condition);
    if (src) {
      /* 沿用 plant-scene__svg 的尺寸约定，外加 __img 负责比例与对齐 */
      return dom.el('img', {
        class: 'plant-scene__svg plant-scene__img' + (className ? ' ' + className : ''),
        src: src,
        alt: describe(plantType, stage, condition),
        decoding: 'async'
      });
    }
    /* 状态类只挂在容器上：svg 自己再带一份会和容器的状态互相覆盖 */
    var svg = dom.svg(
      'plant-scene__svg' + (className ? ' ' + className : ''),
      '0 0 180 170',
      markupFor(plantType, stage)
    );
    return svg;
  }

  function scene(view, options) {
    var opts = options || {};
    var condition = normalizeCondition(view.condition);
    var wrap = dom.el('div', {
      class: 'garden-scene plant-scene plant--' + condition,
      role: 'img',
      'aria-label': describe(view.plantType, view.stage, condition)
    });
    wrap.appendChild(dom.el('span', { class: 'plant-scene__drop', 'aria-hidden': 'true' }));
    wrap.appendChild(dom.el('span', { class: 'plant-scene__drop plant-scene__drop--two', 'aria-hidden': 'true' }));
    var figure = sprite(view.plantType, view.stage, condition);
    /* 容器已经用 role="img" + aria-label 描述了整株，内层图片不再重复读屏 */
    if (figure.tagName === 'IMG') figure.setAttribute('alt', '');
    wrap.appendChild(figure);
    if (opts.note) {
      wrap.appendChild(dom.el('span', { class: 'plant-scene__note', text: opts.note }));
    }
    return wrap;
  }

  C.views = C.views || {};
  C.views.plantScene = scene;
  C.views.plantSprite = sprite;
  C.views.plantIcon = icon;
  C.views.plant = {
    STAGES: STAGES,
    STAGE_LABEL: STAGE_LABEL,
    CONDITIONS: CONDITIONS,
    CONDITION_LABEL: CONDITION_LABEL,
    PLANTS: PLANTS,
    PLANT_LABEL: PLANT_LABEL,
    scene: scene,
    sprite: sprite,
    icon: icon,
    describe: describe
  };
}(window));
