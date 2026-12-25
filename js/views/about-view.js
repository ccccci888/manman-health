/*
 * B11 关于视图（骨架阶段）
 * 纯静态：版本、三条取向、免责声明与项目信息。免责声明全文可见、不折叠。
 */
(function (global) {
  'use strict';

  var C = (global.CHealth = global.CHealth || {});
  var dom = C.utils.dom;

  C.views = C.views || {};

  C.views.about = function (root) {
    dom.clear(root);

    var hero = dom.el('section', { class: 'app-hero glass glass--card' }, [
      dom.el('div', {}, [
        dom.el('p', { class: 'view__eyebrow', text: 'ABOUT' }),
        dom.el('h2', { class: 'app-hero__greeting', text: '慢慢健康' }),
        dom.el('p', {
          class: 'app-hero__line',
          text: '个人慢性病综合健康日志管理系统。不追着你打卡，只帮你把日子记下来，再一起看看变化。'
        }),
        dom.el('p', {
          class: 'app-hero__line',
          style: 'margin-top:10px;font-size:14.5px',
          text: '纯前端 · 本地存储 · 离线可用 · 无需账号'
        })
      ]),
      dom.el('span', { class: 'app-hero__badge', text: '数据只在这台设备' })
    ]);

    var values = dom.el('section', { class: 'app-card glass glass--card app-card--large' }, [
      dom.el('div', { class: 'app-card__head' }, [
        dom.el('div', {}, [
          dom.el('h3', { class: 'app-card__title', text: '三条取向' }),
          dom.el('span', { class: 'app-card__sub', text: '决定了这个应用长什么样、怎么说话' })
        ])
      ]),
      dom.el('p', {
        class: 'about-lead',
        text: '很多健康应用把记录变成任务：没记就红点，断了就扣分。这个项目想反过来——记录是为了回看，不是为了被评价。'
      }),
      dom.el('div', { class: 'about-values' }, [
        value('安静记录，长期陪伴', '界面低饱和、动效克制，不制造紧迫感。'),
        value('先看趋势，再谈改变', '指数只做参考，不做诊断，也不替代医嘱。'),
        value('默认本地保存', '无需账号，默认离线。开启远程问答后，健康摘要与近期会话会发送到你配置的服务。')
      ])
    ]);

    var features = dom.el('section', { class: 'app-card glass glass--card app-card--large' }, [
      dom.el('div', { class: 'app-card__head' }, [
        dom.el('div', {}, [
          dom.el('h3', { class: 'app-card__title', text: '能做什么' }),
          dom.el('span', { class: 'app-card__sub', text: '九个页面，覆盖记录、台账、回顾与设置' })
        ])
      ]),
      dom.el('ul', { class: 'app-key-list' }, [
        feature('慢病档案', '名称与忌口标签，归档后历史仍保留'),
        feature('症状日志', '1–10 分记录不适，按日期时间线排列'),
        feature('饮食记录', '三餐与加餐、忌口勾选、备注'),
        feature('睡眠记录', '跨天时长、星级与备注'),
        feature('药品台账', '固定清单、每日打卡、图片可选'),
        feature('历史与趋势', '日期筛选、7/30 天三条曲线、按日分组'),
        feature('健康花园', '记录与达标换水滴，浇水促成长'),
        feature('设置与关于', '主题、目标睡眠、数据导出与免责声明')
      ])
    ]);

    var meta = dom.el('section', { class: 'app-card glass glass--card' }, [
      dom.el('div', { class: 'app-card__head' }, [
        dom.el('div', {}, [
          dom.el('h3', { class: 'app-card__title', text: '项目信息' }),
          dom.el('span', { class: 'app-card__sub', text: '关于这个应用' })
        ])
      ]),
      dom.el('dl', { class: 'app-kv' }, [
        kv('版本', 'v1.0.0'),
        kv('运行方式', '双击 HTML 即可使用，也可部署为纯静态站点'),
        kv('数据存储', '日志存于当前浏览器，可在设置中备份或清空')
      ])
    ]);

    var legal = dom.el('section', { class: 'app-card about-legal' }, [
      dom.el('div', { class: 'app-card__head' }, [
        dom.el('div', {}, [
          dom.el('h3', { class: 'app-card__title', text: '医疗免责声明' }),
          dom.el('span', { class: 'app-card__sub', text: '请先读这一段' })
        ])
      ]),
      dom.el('ol', {}, [
        dom.el('li', { text: '本系统仅用于个人健康日志记录与趋势观察，不提供医学诊断、用药建议或治疗方案。' }),
        dom.el('li', { text: '健康指数是自我管理的参考分，不具临床意义，不能作为就医或停药依据。' }),
        dom.el('li', { text: '药品库为演示数据，用法用量请以医嘱和药品说明书为准。' }),
        dom.el('li', { text: '记录缺失、设备时间被修改都会影响指数与趋势，请结合实际情况理解。' }),
        dom.el('li', { text: '如有身体不适，请及时就医；紧急情况请立即联系急救。' })
      ])
    ]);

    root.appendChild(hero);
    root.appendChild(dom.el('div', { style: 'margin-top:16px' }, [values]));
    root.appendChild(dom.el('div', { class: 'app-grid', style: 'margin-top:16px' }, [features, meta]));
    root.appendChild(dom.el('div', { style: 'margin-top:16px' }, [legal]));

    function value(title, desc) {
      return dom.el('div', { class: 'about-value' }, [
        dom.el('strong', { text: title }),
        dom.el('span', { text: desc })
      ]);
    }

    function feature(name, desc) {
      return dom.el('li', { class: 'app-key' }, [
        dom.el('code', { text: name, style: 'font-family:var(--font-sans);font-size:14.5px;font-weight:600' }),
        dom.el('span', { text: desc })
      ]);
    }

    function kv(label, value) {
      return dom.el('div', { class: 'app-kv__row' }, [
        dom.el('dt', { text: label }),
        dom.el('dd', { text: value })
      ]);
    }
  };
}(window));
