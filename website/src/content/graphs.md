Two customers can have the same name and still represent different objects. The test is whether editing one also changes the other. The restored customer is new, but both references inside the restored order can reach it.

## Shared identity

Native JSON repeats the customer's fields. After parsing, buyer and recipient are independent. Compact JSONY can assign a local identity and point both fields at one restored object.

## Cycles

A self-reference points back to the root. A mutual reference returns through a second object. Native JSON rejects both examples. Keep the connected values in one round trip so each local reference can resolve.

## Try the relationships

Switch the graph below. Matching node numbers identify the same object within each diagram. Compare the links and the equality checks, even when the field values look identical.
