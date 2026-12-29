# Parrot brain

Seven parrots, the green, red-beaked kind seen all over Kerala, that live on a word in a web page. A small neural network decides what each one does, and a flight simulation decides how it gets there.

![Seven parrots on the word Parrots: some preen, some fly, and most scatter when the pointer rushes in](docs/demo.gif)

- **Runs in the browser.** The network has 5,429 weights in a 14 KB file. There are no dependencies and no requests to a server.
- **Trained on a laptop**, on the processor, in about 45 minutes. The training code is here.
- **Works on any text**, in any font or script.

## Try it

You need Node 22 or newer.

```sh
git clone https://github.com/nimdme/parrot-brain.git
cd parrot-brain
npm run demo
```

Open <http://localhost:4500/>. Come close slowly and rest the pointer, and they get used to you. Rush at them and they leave. The table shows what each bird is doing and what it is likely to do next.

## The birds

All seven share one network. What differs is five traits (bold, social, playful, vocal, lazy), which are part of its input. The first six are three pairs of mates.

| Bird | In simulated days it mostly |
|---|---|
| the scout | keeps watch, dances, stretches |
| the shadow | sits quietly and grooms its mate |
| the clown | dances and moves around the most |
| the carer | preens, grooms its mate, watches |
| the gossip | calls the most and watches the others |
| the dozer | sits still, naps, yawns |
| the loner | hangs upside down the most and moves the least |

They react to the pointer, clicks, scrolling, a change of light, the visitor coming back, and each other. They call most at dawn and sleep at night, by the visitor's clock.

## Use it on your page

```js
import { createFlock, loadBrain, weights } from './src/index.js';

const layer = document.querySelector('#stage'); // must be positioned
const flock = createFlock(layer, {
  brain: loadBrain(weights),
  size: () => 36,
  seats: () => [{ key: 'a', x: 120, y: 80 }, { key: 'b', x: 180, y: 80 } /* at least seven */],
  sky: () => ({ left: 0, top: 0, right: layer.clientWidth, bottom: layer.clientHeight }),
});

let last = 0;
requestAnimationFrame(function frame(ms) {
  const t = ms / 1000;
  flock.step({ t, dt: Math.min(0.033, t - last), pointer: null });
  last = t;
  requestAnimationFrame(frame);
});
```

Set the colours in CSS: `--parrot-green`, `--parrot-wing`, `--parrot-dark` and `--parrot-red`. Give the layer `isolation: isolate`, so birds can pass behind the text. `demo/letters.js` finds seats on text, and `demo/demo.js` is a complete example, including `prefers-reduced-motion`. All options are described above `createFlock` in `src/flock.js`.

## Documentation

- [How it works](docs/how-it-works.md): the mind, the body and the flight model
- [Training](docs/training.md): how to train it, and how to change their behaviour

## Limits

- The training score measures what I decided looks alive. It is not a model of real parrots.
- There are always seven birds.
- A bird sometimes repeats an action. That is the weakest part of the score.
- They sit still less than intended: about 37% of the simulated day, where the goal was at least 40%.
- The drawing is a side view. Turns are narrowed and the wings are projected, but there is no real front view.

## Tests

```sh
npm test
```

This flies 1,000 simulated flights, checks the network's output and its most important reactions, and checks that it still beats the hand-written rules.

## Licence

[MIT](LICENSE)
