#!/bin/sh
set -eu

BOOTSTRAP="kafka:29092"

for topic in \
  pricepulse.scrape.requested:3 \
  pricepulse.price.fetched:3 \
  pricepulse.price.updated:3 \
  pricepulse.alert.triggered:3 \
  pricepulse.dlq:1
do
  name="${topic%%:*}"
  parts="${topic##*:}"
  /opt/kafka/bin/kafka-topics.sh \
    --bootstrap-server "$BOOTSTRAP" \
    --create --if-not-exists \
    --topic "$name" \
    --partitions "$parts" \
    --replication-factor 1
done

echo "Kafka KRaft topics verified."
