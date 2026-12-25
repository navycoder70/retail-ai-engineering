# Damga · Turkish retail intent baseline

A randomly initialized 24-dimensional, two-head PyTorch attention classifier predicts sales, capacity or returns. Period and city are fixture fields. No free-form SQL generation.

Base training uses 72 examples in two classes. Adaptation freezes the base and updates a rank-2 residual on the head for 70 epochs on 108 examples. Validation and test have 36 examples each. Each split uses separate templates, with shared slots. Word tokenization uses the training vocabulary. Unknown words map to padding.

The two-class baseline scored 24/36. Nearest one-example prototypes and the adapted head both scored 36/36. Storing merged weights in int8 and dequantizing before inference retained 36/36. This is not an int8 kernel speed test. The small templated evaluation cannot establish the value of fine-tuning over prompting. No QLoRA or pretrained LLM is involved. See damga.json for every label, loss curve and prediction.

## SmolLM2 adaptation

[Base model](https://huggingface.co/HuggingFaceTB/SmolLM2-135M) pinned by revision in both scripts. Transformers 4.57.3, PEFT 0.18.0 and PyTorch CPU 2.16.0. Use Python 3.12 and run lora.py and lora_v2.py after generating damga.json. The scripts download public pretrained weights, train adapters in memory and export evaluation reports. They do not deploy a chatbot.

We adapt q_proj, v_proj and down_proj in the last four layers with rank 4, alpha 8, dropout 0.05 and 64,512 trainable parameters. Rank 4 is a CPU-budget choice, not a selected optimum. Labels A/B/C correspond to sales/capacity/returns. Only these three tokens compete at inference.

- Run 1, full vocabulary loss and label description in prompt. 14/36 before vs 12/36 after 4 epochs. Lower loss did not imply higher accuracy.
- Run 2, restricted label loss, shorter prompt and two fresh held-out templates. 23/72 before vs 60/72 after. Chose epoch 6 of 7 by validation loss. No test labels used to update weights. Inspect lora_v2.json for per-example labels and predictions.

The two runs use different prompts and test sets. Compare within each run only. The vocabulary, stores and periods overlap across splits. These synthetic measurements do not show open-domain Turkish proficiency. No quantized LoRA training was performed.
