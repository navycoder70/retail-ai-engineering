"""Small Turkish intent adaptation experiment. No pretrained LLM."""

import torch, json, random, time
from torch import nn
from pathlib import Path

torch.manual_seed(42)
torch.set_num_threads(2)
random.seed(42)
phrases = ["satış tutarı", "kapasite miktarı", "iade adedi"]
labels = ["sales", "capacity", "returns"]


def examples(frames):
    return [
        (frame.format(metric=m, period=w, city=c), i, w, c)
        for i, m in enumerate(phrases)
        for w in (2, 4, 8, 12)
        for c in ["Ankara", "İzmir", "Bursa"]
        for frame in frames
    ]


train = examples(
    [
        "{city} son {period} hafta {metric}",
        "{metric} raporu {city} {period} hafta",
        "{city} için {metric} son {period} hafta",
    ]
)
val = examples(["son {period} hafta {city} {metric} göster"])
test = examples(["{period} hafta boyunca {city} için toplam {metric} nedir"])
vocab = {
    w: i + 1 for i, w in enumerate(sorted({w for row in train for w in row[0].split()}))
}


def batch(rows):
    return torch.tensor(
        [
            [vocab.get(w, 0) for w in r[0].split()] + [0] * (12 - len(r[0].split()))
            for r in rows
        ]
    ), torch.tensor([r[1] for r in rows])


class Small(nn.Module):
    def __init__(self):
        super().__init__()
        self.emb = nn.Embedding(len(vocab) + 1, 24, padding_idx=0)
        self.attn = nn.MultiheadAttention(24, 2, batch_first=True)
        self.head = nn.Linear(24, 3)
        self.down = nn.Linear(24, 2, bias=False)
        self.up = nn.Linear(2, 3, bias=False)
        nn.init.zeros_(self.up.weight)

    def features(self, x):
        a = self.emb(x)
        return self.attn(a, a, a, key_padding_mask=x == 0, need_weights=False)[0].mean(
            1
        )

    def forward(self, x):
        h = self.features(x)
        return self.head(h) + self.up(self.down(h))


model = Small()
# Base learns two classes before the introduction of returns.
base = [r for r in train if r[1] != 2]
loss = nn.CrossEntropyLoss()


def fit(rows, n):
    x, y = batch(rows)
    vx, vy = batch(val)
    opt = torch.optim.Adam([p for p in model.parameters() if p.requires_grad], lr=0.025)
    history = []
    for epoch in range(n):
        opt.zero_grad()
        error = loss(model(x), y)
        error.backward()
        opt.step()
        with torch.no_grad():
            history.append([error.item(), loss(model(vx), vy).item()])
    return history


X, Y = batch(test)


@torch.no_grad()
def measure(fn):
    output = fn(X).argmax(1)
    times = []
    for _ in range(50):
        start = time.perf_counter()
        fn(X)
        times.append(1000 * (time.perf_counter() - start))
    return dict(
        correct=int((output == Y).sum()),
        total=len(test),
        batch_ms=round(sum(times) / len(times), 4),
        pred=output.tolist(),
    )


model.down.requires_grad_(False)
model.up.requires_grad_(False)
fit(base, 25)
model.eval()
report = {"base": measure(model)}
examples_x, _ = batch([train[i * 36] for i in range(3)])
report["one-shot prototypes"] = measure(
    lambda x: -torch.cdist(model.features(x), model.features(examples_x))
)
model.requires_grad_(False)
model.down.requires_grad_(True)
model.up.requires_grad_(True)
history = fit(train, 70)
report["rank-2"] = measure(model)
# Symmetric int8 storage for classifier weights only, dequantized for CPU inference.
w = (model.head.weight + model.up.weight @ model.down.weight).detach()
scale = w.abs().max() / 127
q = (w / scale).round().to(torch.int8)
report["int8 head"] = measure(
    lambda x: nn.functional.linear(
        model.features(x), q.float() * scale, model.head.bias
    )
)
print({k: v["correct"] for k, v in report.items()})
Path("damga.json").write_text(
    json.dumps(
        dict(
            history=history,
            report=report,
            test=test,
            labels=labels,
            train=train,
            val=val,
        ),
        ensure_ascii=False,
    ),
    encoding="utf8",
)
