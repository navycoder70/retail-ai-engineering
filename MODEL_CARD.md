# Damga · Turkish retail intent baseline

A randomly initialized 24-dimensional, two-head PyTorch attention classifier predicts sales, capacity or returns. Period and city are fixture fields. No free-form SQL generation.

Base training uses 72 examples in two classes. Adaptation freezes the base and updates a rank-2 residual on the head for 70 epochs on 108 examples. Validation and test have 36 examples each. Each split uses separate templates, with shared slots. Word tokenization uses the training vocabulary. Unknown words map to padding.

The two-class baseline scored 24/36. Nearest one-example prototypes and the adapted head both scored 36/36. Storing merged weights in int8 and dequantizing before inference retained 36/36. This is not an int8 kernel speed test. The small templated evaluation cannot establish the value of fine-tuning over prompting. No QLoRA or pretrained LLM is involved. See damga.json for every label, loss curve and prediction.
