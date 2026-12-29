# Training

Everything runs on the processor with plain Node, without packages.

| File | What it does |
|---|---|
| `train/world.js` | A simulated page with a visitor. It uses the same `mind.js` as the browser |
| `train/score.js` | Scores a flock from 0 to 100 |
| `train/teacher.js` | Hand-written behaviour |
| `train/imitate.js` | Step 1: the network learns to copy the teacher |
| `train/evolve.js` | Step 2: evolution improves it |
| `train/export.js` | Packs the weights into `src/brain.js` |

## Commands

```sh
npm run imitate                         # step 1, about a minute
npm run evolve -- --fresh --minutes 45  # step 2, from the imitation
npm run evolve -- --minutes 45          # continue from the best so far
npm run score                           # the score and its parts
npm run who                             # how each character spends its day
npm run export                          # write src/brain.js
```

`--fresh` replaces `weights/evolved.json` as soon as it finds an improvement, so keep a copy of weights you like. Other options for `evolve` are `--workers`, `--pairs`, `--seeds`, `--lr`, `--spread` and `--seed`.

## Step 1: imitation

The teacher runs in 300 simulated worlds. The network learns its choices with ordinary backpropagation. This gives evolution sensible birds to start from.

## Step 2: evolution

There is no gradient for "looks alive", so this step uses evolution strategies. Each round makes 80 slightly changed copies of the network, scores each one in nine simulated minutes, and moves the weights towards the better ones. Every eight rounds the result is scored on 54 other worlds, and it is saved only if it is the best so far.

## The score

| Part | What it rewards |
|---|---|
| safety, calm | leaving when the pointer rushes in, and not without a reason |
| needs, night | resting, preening, and sleeping at night |
| mates, flying | time beside the mate; some flying, not too much |
| variety, rhythm | every action has its share of the day; few repeats |
| character | each trait shows in the behaviour, and the birds differ from each other |
| context | answering calls, yawns, shaking, a change of light; a dawn chorus and quiet evenings |
| expression | posture that matches how the bird feels |

The parts are multiplied together (a weighted geometric mean), so a bad part can't be hidden by a good one.

Results on 54 worlds that were not used in training:

| | Score |
|---|---|
| random choices | 28.0 |
| the hand-written teacher | 84.0 |
| the trained network | 95.4 |

## Changing their behaviour

Change what is rewarded, not the weights. `FILL` in `train/score.js` holds the share of the day for each action, `ANSWERS` how often they should react to something, and `WEIGHTS` how much each part counts. Then run `evolve` without `--fresh`, and `export`.

After a change to the senses, actions, traits or layer sizes in `src/mind.js`, start again with `imitate`. A new action also needs an animation in `src/acts.js`, and a new sense must be filled in by both `src/flock.js` and `train/world.js`.
