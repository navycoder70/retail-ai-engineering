"""Turkish intent classification via next-token LoRA on a pretrained causal LM."""

import json, time, torch
from pathlib import Path
from peft import get_peft_model, LoraConfig, TaskType
from transformers import AutoModelForCausalLM, AutoTokenizer

torch.set_num_threads(4)
torch.manual_seed(2026)
model_id = "HuggingFaceTB/SmolLM2-135M"
revision = "93efa2f097d58c2a74874c7e644dbc9b0cee75a2"
tok = AutoTokenizer.from_pretrained(model_id, revision=revision)
tok.padding_side = "left"
tok.pad_token = tok.eos_token
base = AutoModelForCausalLM.from_pretrained(
    model_id, revision=revision, use_safetensors=True
)
base.config.use_cache = False
data = json.loads(Path("damga.json").read_text(encoding="utf8"))
frames = [
    "{city} mağazaları için {period} haftalık {metric} raporunu çıkar",
    "Bana {metric} verisini ver, dönem {period} hafta, şehir {city}",
]
data["test"] = [
    [f.format(city=c, period=w, metric=m), i, w, c]
    for f in frames
    for i, m in enumerate(["satış tutarı", "kapasite miktarı", "iade adedi"])
    for c in ["Bursa", "İzmir", "Ankara"]
    for w in [2, 4, 8, 12]
]
assert not {row[0] for row in data["test"]} & {
    row[0] for row in data["train"] + data["val"]
}
labels = [tok.encode(" " + c, add_special_tokens=False) for c in "ABC"]
assert all(len(x) == 1 for x in labels)
ids = [v[0] for v in labels]


def batch(rows):
    prompts = [r[0] + "\nEtiket:" for r in rows]
    return tok(prompts, padding=True, return_tensors="pt"), torch.tensor(
        [r[1] for r in rows]
    )


def logits(model, rows):
    x, y = batch(rows)
    return model(**x, logits_to_keep=1).logits[:, -1, :], y


@torch.no_grad()
def evaluate(model, rows):
    model.eval()
    results = []
    start = time.monotonic()
    for i in range(0, len(rows), 12):
        z, y = logits(model, rows[i : i + 12])
        results.append(z)
    z = torch.cat(results)
    y = torch.tensor([r[1] for r in rows])
    pred = z[:, ids].argmax(1)
    return dict(
        correct=int((pred == y).sum()),
        total=len(y),
        seconds=round(time.monotonic() - start, 3),
        loss=torch.nn.functional.cross_entropy(z[:, ids], y).item(),
        pred=pred.tolist(),
    )


report = dict(
    model=model_id,
    revision=revision,
    rank=4,
    epochs=[],
    base=evaluate(base, data["test"]),
)
print("base", report["base"]["correct"], flush=True)
layers = list(range(base.config.num_hidden_layers - 4, base.config.num_hidden_layers))
net = get_peft_model(
    base,
    LoraConfig(
        task_type=TaskType.CAUSAL_LM,
        r=4,
        lora_alpha=8,
        target_modules=["q_proj", "v_proj", "down_proj"],
        layers_to_transform=layers,
        lora_dropout=0.05,
    ),
)
report["trainable"] = sum(p.numel() for p in net.parameters() if p.requires_grad)
opt = torch.optim.AdamW((p for p in net.parameters() if p.requires_grad), lr=0.002)
best = float("inf")
report["test"] = data["test"]
for epoch in range(7):
    order = torch.randperm(len(data["train"])).tolist()
    losses = []
    net.train()
    for i in range(0, len(order), 12):
        opt.zero_grad()
        z, y = logits(net, [data["train"][j] for j in order[i : i + 12]])
        loss = torch.nn.functional.cross_entropy(z[:, ids], y)
        loss.backward()
        torch.nn.utils.clip_grad_norm_(net.parameters(), 1.0)
        opt.step()
        losses.append(loss.item())
    val = evaluate(net, data["val"])
    report["epochs"].append(
        dict(
            train=sum(losses) / len(losses),
            validation=val["loss"],
            correct=val["correct"],
        )
    )
    if val["loss"] < best:
        best = val["loss"]
        report["selected_epoch"] = epoch + 1
        state = {
            n: p.detach().clone() for n, p in net.named_parameters() if p.requires_grad
        }
    print(report["epochs"][-1], flush=True)
net.load_state_dict(state, strict=False)
report["adapted"] = evaluate(net, data["test"])
print("adapted", report["adapted"]["correct"])
Path("lora_v2.json").write_text(json.dumps(report, indent=2))
