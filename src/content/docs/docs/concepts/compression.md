---
title: Compression
description: The algorithms that TritanDB uses to compress timestamps and values.
---

TritanDB compresses each column separately. The values of a column are split into vectors of 1024 values. Each vector selects the encoding that gives the smallest result.

All encodings are lossless. Every value decodes to the same bits, including NaN, ±0, infinities and subnormal numbers.

| Data | Encoding |
|---|---|
| Timestamps | Delta and frame of reference, then bit-packing |
| Floating-point fields | ALP, or ALP-RD for values that are not decimals |
| Integer fields | Frame of reference or delta, then bit-packing |
| Boolean fields | Bit-packing at 1 bit per value, or 0 bits if constant |
| String fields | A dictionary for each block, then bit-packed codes |

## Timestamps

TritanDB stores the first timestamp of a vector. Then it stores the difference between each pair of timestamps, minus the smallest difference. The results are bit-packed at the smallest width that holds them.

When a sensor sends data at a constant interval, all differences are equal. The width is then 0 bits. A vector of 1024 timestamps uses 21 bytes.

## Floating-point values: ALP

Most sensor values start as short decimal numbers, such as `23.4`. ALP (Adaptive Lossless floating-Point compression) uses this.

For each vector, ALP finds a power of 10 that changes the values to integers: `23.4` becomes `234`. Then it encodes the integers with frame of reference and bit-packing. A value that does not decode to the same bits is kept as an exception, with its position.

Some values are not decimals, for example the result of a calculation. For these, ALP-RD splits each value into two parts. The high bits change little and use a small dictionary. The low bits are bit-packed.

## Integers: frame of reference

Frame of reference (FOR) subtracts the minimum of the vector from each value. The results are small and are bit-packed. For values that increase, such as counters, delta encoding is applied first.

## Bit-packing: FastLanes

TritanDB packs full vectors with the FastLanes layout. The layout puts the 1024 values in 16 lanes. The CPU can pack and unpack all lanes in parallel with SIMD instructions. This works on x86-64 (SSE, AVX2, AVX-512) and ARM (NEON).

## Write-ahead log

Log records use a simpler encoding that is fast to write and to read again. Series ids and timestamps are stored as small differences. A float that is a short decimal is stored as its digits, if they give back the same bits.

## References

- Afroozeh, Kuffó and Boncz. [ALP: Adaptive Lossless floating-Point Compression](https://dl.acm.org/doi/10.1145/3626717). SIGMOD 2024.
- Afroozeh and Boncz. [The FastLanes Compression Layout](https://www.vldb.org/pvldb/vol16/p2132-afroozeh.pdf). VLDB 2023.
