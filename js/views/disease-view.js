/*
 * B04 慢性病管理视图
 * 卡片网格 + 弹窗表单；归档只是打标记，卡片从主网格移到「已归档」里，随时可以恢复。
 */
(function (global) {
  'use strict';

  var C = (global.CHealth = global.CHealth || {});
  var dom = C.utils.dom;
  var date = C.utils.date;
  var kit = C.views.kit;

  C.views = C.views || {};

  C.views.disease = function (root) {
    var showArchived = false;

    render();

    function render() {
      dom.clear(root);
      var active = C.controllers.disease.listActive();
      var archived = C.controllers.disease.listArchived();

      var wrap = dom.el('div', { class: 'page-stack' });
      wrap.appendChild(toolbar(active, archived));

      if (!active.length) {
        wrap.appendChild(emptyWithButton());
      } else {
        var grid = dom.el('div', { class: 'disease-grid' });
        active.forEach(function (disease) { grid.appendChild(diseaseCard(disease, false)); });
        wrap.appendChild(grid);
      }

      if (archived.length) wrap.appendChild(archivedBlock(archived));
      wrap.appendChild(noteCard());

      root.appendChild(wrap);
    }

    function emptyWithButton() {
      var section = kit.emptyCard({ title: '还没有慢病档案', desc: '症状要挂在某一种慢病上，饮食的忌口标签也从这里来。先加上第一种吧。' });
      var holder = section.querySelector('.empty-state');
      var button = dom.el('button', { class: 'btn btn--primary', type: 'button', text: '新增第一种慢病' });
      button.addEventListener('click', function () { openForm(null); });
      holder.appendChild(button);
      return section;
    }

    function toolbar(active, archived) {
      var add = dom.el('button', { class: 'btn btn--primary', type: 'button' }, [
        dom.icon('i-plus'),
        dom.el('span', { text: '新增慢病' })
      ]);
      add.addEventListener('click', function () { openForm(null); });

      return dom.el('div', { class: 'page-toolbar glass glass--card' }, [
        dom.el('div', {}, [
          dom.el('p', { class: 'page-toolbar__title', text: active.length + ' 项未归档' }),
          dom.el('p', {
            class: 'page-toolbar__sub',
            text: archived.length
              ? '另有 ' + archived.length + ' 项已归档，历史记录仍然保留。'
              : '这里只显示未归档的慢病；归档后历史记录仍然保留。'
          })
        ]),
        add
      ]);
    }

    function diseaseCard(disease, isArchived) {
      var tags = dom.el('div', { class: 'disease-card__tags' });
      if ((disease.tabooTags || []).length) {
        disease.tabooTags.forEach(function (tag) {
          tags.appendChild(dom.el('span', { class: 'chip chip--static', text: tag }));
        });
      } else {
        tags.appendChild(dom.el('span', { class: 'disease-card__no-tags', text: '还没有忌口标签' }));
      }

      var actions = dom.el('div', { class: 'disease-card__actions' });
      if (isArchived) {
        var restore = dom.el('button', { class: 'btn btn--ghost btn--small', type: 'button', text: '恢复' });
        restore.addEventListener('click', function () {
          C.controllers.disease.setArchived(disease.id, false);
          C.ui.toast('「' + disease.name + '」已恢复');
          render();
        });
        actions.appendChild(restore);
      } else {
        var edit = dom.el('button', { class: 'btn btn--ghost btn--small', type: 'button', text: '编辑' });
        edit.addEventListener('click', function () { openForm(disease); });
        var archive = dom.el('button', { class: 'btn btn--ghost btn--small btn--quiet-danger', type: 'button', text: '归档' });
        archive.addEventListener('click', function () { archiveDisease(disease); });
        actions.appendChild(edit);
        actions.appendChild(archive);
      }

      return dom.el('article', {
        class: 'disease-card glass glass--solid' + (isArchived ? ' disease-card--archived' : '')
      }, [
        dom.el('div', { class: 'disease-card__head' }, [
          dom.el('h3', { class: 'disease-card__name', text: disease.name }),
          dom.el('span', { class: 'disease-card__meta', text: '创建于 ' + String(disease.createdAt).slice(0, 10) })
        ]),
        tags,
        actions
      ]);
    }

    function archivedBlock(archived) {
      var toggle = dom.el('button', {
        class: 'disease-archived__toggle',
        type: 'button',
        'aria-expanded': showArchived ? 'true' : 'false'
      }, [
        dom.el('span', { text: '已归档 ' + archived.length + ' 项' }),
        dom.icon('i-chevron', 'disease-archived__chevron')
      ]);

      var body = dom.el('div', { class: 'disease-grid disease-grid--archived' });
      archived.forEach(function (disease) { body.appendChild(diseaseCard(disease, true)); });
      body.hidden = !showArchived;

      toggle.addEventListener('click', function () {
        showArchived = !showArchived;
        toggle.setAttribute('aria-expanded', showArchived ? 'true' : 'false');
        body.hidden = !showArchived;
      });

      return dom.el('section', { class: 'disease-archived glass glass--card' }, [toggle, body]);
    }

    function noteCard() {
      return dom.el('section', { class: 'app-card glass glass--card' }, [
        dom.el('div', { class: 'app-card__head' }, [
          dom.el('div', {}, [
            dom.el('h3', { class: 'app-card__title', text: '这些标签会用在哪里' }),
            dom.el('span', { class: 'app-card__sub', text: '只影响饮食页的可勾选标签与健康指数的忌口维度' })
          ])
        ]),
        dom.el('ul', { class: 'app-steps' }, [
          dom.el('li', {}, [dom.el('span', { text: '症状记录挂在某一种慢病上，按慢病回看更清楚。' })]),
          dom.el('li', {}, [dom.el('span', { text: '所有未归档慢病的忌口标签取并集，出现在饮食表单里。' })]),
          dom.el('li', {}, [dom.el('span', { text: '保存饮食记录时打上忌口标记，当天指数会扣分。' })])
        ])
      ]);
    }

    function archiveDisease(disease) {
      C.ui
        .confirm({
          title: '归档「' + disease.name + '」？',
          desc: '归档后它不再出现在症状与忌口的可选列表里，也无法新增关联记录；已有的历史记录、标签与创建时间都会保留，随时可以恢复。',
          confirmText: '归档'
        })
        .then(function (ok) {
          if (!ok) return;
          C.controllers.disease.setArchived(disease.id, true);
          C.ui.toast('已归档，历史记录仍然保留');
          render();
        });
    }

    /* 弹窗表单：名称 + 标签编辑器 */
    function openForm(disease) {
      var tags = disease ? (disease.tabooTags || []).slice() : [];
      var isEdit = !!disease;

      var nameInput = dom.el('input', {
        class: 'field__control',
        type: 'text',
        id: 'disease-name',
        maxlength: '20',
        autocomplete: 'off',
        placeholder: '比如：慢性胃炎',
        value: disease ? disease.name : ''
      });
      var nameCount = dom.el('span', {
        class: 'field__count',
        text: C.utils.id.length(nameInput.value) + ' / 20'
      });
      var nameField = dom.el('div', { class: 'field', 'data-field': 'name' }, [
        dom.el('div', { class: 'field__label-row' }, [
          dom.el('label', { class: 'field__label', for: 'disease-name', text: '慢病名称' }),
          dom.el('span', { class: 'field__required', 'aria-hidden': 'true', text: '*' }),
          nameCount
        ]),
        nameInput,
        dom.el('p', { class: 'field__error', 'data-error': 'name' })
      ]);

      var chipBox = dom.el('div', { class: 'tag-editor__chips' });
      var tagInput = dom.el('input', {
        class: 'field__control',
        type: 'text',
        id: 'disease-tag',
        maxlength: '10',
        autocomplete: 'off',
        placeholder: '比如：辛辣'
      });
      var addTag = dom.el('button', { class: 'btn btn--secondary', type: 'button', text: '添加' });
      var tagCount = dom.el('span', { class: 'field__count', text: '0 / 10' });

      var tagField = dom.el('div', { class: 'field', 'data-field': 'tabooTags' }, [
        dom.el('div', { class: 'field__label-row' }, [
          dom.el('span', { class: 'field__label', text: '忌口标签' }),
          dom.el('span', { class: 'field__optional', text: '可留空' }),
          tagCount
        ]),
        chipBox,
        dom.el('div', { class: 'tag-editor__input' }, [tagInput, addTag]),
        dom.el('p', { class: 'field__hint', text: '回车或点「添加」加入；点标签上的 × 移除。最多 10 个，每个不超过 10 字。' }),
        dom.el('p', { class: 'field__error', 'data-error': 'tabooTags' })
      ]);

      function drawTags() {
        dom.clear(chipBox);
        if (!tags.length) {
          chipBox.appendChild(dom.el('span', { class: 'tag-editor__empty', text: '还没有标签' }));
        }
        tags.forEach(function (tag) {
          var chip = dom.el('span', { class: 'chip chip--selected tag-editor__chip' }, [
            dom.el('span', { text: tag })
          ]);
          var remove = dom.el('button', { class: 'tag-editor__remove', type: 'button', 'aria-label': '移除标签 ' + tag }, [
            dom.icon('i-close')
          ]);
          remove.addEventListener('click', function () {
            tags = tags.filter(function (item) { return item !== tag; });
            drawTags();
          });
          chip.appendChild(remove);
          chipBox.appendChild(chip);
        });
        tagCount.textContent = tags.length + ' / 10';
      }

      function commitTag() {
        var value = tagInput.value.trim();
        tagInput.value = '';
        if (!value) return;
        if (C.utils.id.length(value) > 10) {
          kit.errors.set(form, 'tabooTags', '「' + value + '」超过 10 个字');
          return;
        }
        if (tags.indexOf(value) !== -1) {
          kit.errors.set(form, 'tabooTags', '已经有「' + value + '」这个标签了');
          return;
        }
        if (tags.length >= 10) {
          kit.errors.set(form, 'tabooTags', '标签最多 10 个');
          return;
        }
        tags.push(value);
        kit.errors.set(form, 'tabooTags', '');
        drawTags();
      }

      addTag.addEventListener('click', commitTag);
      tagInput.addEventListener('keydown', function (event) {
        if (event.key === 'Enter') {
          event.preventDefault();
          commitTag();
        }
      });
      nameInput.addEventListener('input', function () {
        nameCount.textContent = C.utils.id.length(nameInput.value) + ' / 20';
      });

      var form = dom.el('form', { class: 'modal-form', novalidate: 'novalidate', id: 'disease-form' }, [
        nameField,
        tagField
      ]);
      drawTags();

      var api = kit.modal({
        title: isEdit ? '编辑慢病' : '新增慢病',
        desc: isEdit ? '改名后历史记录会一起显示新名称。' : '先有慢病，症状记录才有归属。',
        content: form,
        actions: [
          { label: '取消', variant: 'ghost', onClick: function (modalApi) { modalApi.close(); } },
          {
            label: isEdit ? '保存修改' : '保存',
            variant: 'primary',
            onClick: function (modalApi) { submit(modalApi); }
          }
        ]
      });

      function submit(modalApi) {
        kit.errors.clear(form);
        var payload = { name: nameInput.value, tabooTags: tags };
        var result = isEdit
          ? C.controllers.disease.update(disease.id, payload)
          : C.controllers.disease.create(payload);

        if (!result.valid) {
          kit.errors.apply(form, result.errors);
          kit.errors.focusFirst(form);
          return;
        }

        modalApi.close();
        C.ui.toast(isEdit ? '已更新「' + result.value.name + '」' : '已添加「' + result.value.name + '」');
        render();
      }

      nameInput.focus();
      return api;
    }
  };
}(window));
