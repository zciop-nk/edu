# r13 acceptance and research protocol

Goal: system comprehension, design choices, diagnosis and verification. Do not claim measured improvement without learners.

- Pilot: 5–8 consenting learners, include a learner who missed class, beginner and experienced learner. Use the same task set on r10 and r13 with counterbalanced order. No identifying data required.
- Tasks: find a specific lecture; explain BM25 vs Vector; identify a Retriever's input/output and precise source; predict Top-K effect; find why an evidence-insufficient scenario holds; return from explorer to lecture. Measure completion, wrong turns, time, explanation rubric (role, reason, placement, input/output, limitation, verification; each 0–2).
- Record baseline and follow-up separately, avoid claiming causation from a small sample. Capture voluntary feedback and anonymized task logs. No automatic telemetry. Real hardware checklist: iOS Safari and Android Chrome, portrait/landscape, touch pan/pinch, keyboard input, drawer, dropdown, scroll restoration, text zoom, reduced motion.
- Technical gate: all tests and browser matrix green; inspect actual screenshots; verify no root changes. Audit official symbol coverage independently from pedagogical correctness. Course registry validated against real Advanced RAG and two synthetic course fixtures; no invented prior lecture data.
- Existing UI deliberately retains legacy direct links and the original L3 canvas. Full CSS rewrite and actual learner outcome/hardware evidence remain separate acceptance gates.
