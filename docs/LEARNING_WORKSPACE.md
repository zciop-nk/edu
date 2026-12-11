# Learning Workspace — implementation and release gates
- Existing main root remains immutable; only preview tree is published.
- CH02/CH03: all 72/97 official IDs mapped to 32 teaching topics. This is grouped instructional coverage, not 169 independent bespoke illustrations. Unknown chapter/symbol uses official-only fallback.
- Official abstraction L1/L2 groups and original edge IDs; L3 keeps previous explorer; map topic graph merges recurring knowledge and distinguishes aggregated execution links from supplementary related concepts.
- Topic visual components, current-step/selected source, separate concept window, exact official source links, selected student-lab lines, external reference links, learning and simulation activities.
- Desktop, tablet and phone browser smoke check (emulation, not physical device). Original content and typography remain Notebook design system; full legacy CSS audit and human pedagogical review remain separate.
- Publication: branch CI then copy allowlisted assets to main/preview only. GitHub Pages branch deployment requires a user/authorized connector push; token-triggered builds are not assumed. No secret or repository Pages settings changed.
- Prior course material, CH03 blog exact URL, private completion source cannot be invented. Future chapters automatically load public registry/data; additional teaching mappings require review.
